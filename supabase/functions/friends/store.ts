import type { TransactionSql } from '../_shared/deps.ts';
import type { ReportReason } from '../_shared/domain/config.ts';
import { lockSocialPair, lockSocialUser } from '../_shared/social_lock.ts';

export * from './store_invites.ts';

/* Profile, friendship, block, and report queries for `friends` (D55: direct connection bypasses
   RLS, so every statement scopes explicitly by verified userId or canonical pair). */

type Tx = TransactionSql;

/** Social advisory locks (namespace 1, shared with the challenges function). */
export { lockSocialPair, lockSocialUser };

export type PublicIdentity = {
  userId: string;
  username: string | null;
  avatarId: string | null;
};

export async function readPublicIdentity(tx: Tx, userId: string): Promise<PublicIdentity | null> {
  const rows = await tx<{ user_id: string; username: string | null; avatar_id: string | null }[]>`
    select user_id, username::text as username, avatar_id
      from public.profiles
     where user_id = ${userId}
       and consent_learning_data_at is not null`;
  const r = rows[0];
  return r ? { userId: r.user_id, username: r.username, avatarId: r.avatar_id } : null;
}

/** Exact case-insensitive username match (citext); excludes self and blocks in both directions. */
export async function findByExactUsername(
  tx: Tx,
  callerId: string,
  username: string,
): Promise<{ userId: string; username: string; avatarId: string | null } | null> {
  const rows = await tx<{ user_id: string; username: string; avatar_id: string | null }[]>`
    select p.user_id, p.username::text as username, p.avatar_id
      from public.profiles p
     where p.username operator(extensions.=) ${username}::extensions.citext
       and p.user_id <> ${callerId}
       and p.consent_learning_data_at is not null
       and not exists (
         select 1
           from public.blocks_reports br
          where br.kind = 'block'
            and (
              (br.reporter_id = ${callerId} and br.target_id = p.user_id)
              or (br.reporter_id = p.user_id and br.target_id = ${callerId})
            )
       )
     limit 1`;
  const r = rows[0];
  return r ? { userId: r.user_id, username: r.username, avatarId: r.avatar_id } : null;
}

export async function isBlockedEitherWay(tx: Tx, userA: string, userB: string): Promise<boolean> {
  const rows = await tx<{ found: number }[]>`
    select 1 as found
      from public.blocks_reports
     where kind = 'block'
       and (
         (reporter_id = ${userA} and target_id = ${userB})
         or (reporter_id = ${userB} and target_id = ${userA})
       )
     limit 1`;
  return rows.length > 0;
}

export type FriendshipRow = {
  userA: string;
  userB: string;
  status: 'pending' | 'accepted';
  requestedBy: string;
};

export async function readFriendship(
  tx: Tx,
  userA: string,
  userB: string,
): Promise<FriendshipRow | null> {
  const rows = await tx<
    { user_a: string; user_b: string; status: 'pending' | 'accepted'; requested_by: string }[]
  >`
    select user_a, user_b, status, requested_by
      from public.friendships
     where user_a = ${userA} and user_b = ${userB}`;
  const r = rows[0];
  return r
    ? { userA: r.user_a, userB: r.user_b, status: r.status, requestedBy: r.requested_by }
    : null;
}

export async function insertPendingFriendship(
  tx: Tx,
  userA: string,
  userB: string,
  requestedBy: string,
  now: string,
): Promise<void> {
  await tx`
    insert into public.friendships (user_a, user_b, status, requested_by, created_at, responded_at)
    values (${userA}, ${userB}, 'pending', ${requestedBy}, ${now}, null)`;
}

export async function acceptPendingFriendship(
  tx: Tx,
  userA: string,
  userB: string,
  requesterId: string,
  now: string,
): Promise<boolean> {
  const rows = await tx<{ user_a: string }[]>`
    update public.friendships
       set status = 'accepted', responded_at = ${now}
     where user_a = ${userA}
       and user_b = ${userB}
       and status = 'pending'
       and requested_by = ${requesterId}
    returning user_a`;
  return rows.length > 0;
}

export async function deletePendingFriendship(
  tx: Tx,
  userA: string,
  userB: string,
  requestedBy: string,
): Promise<boolean> {
  const rows = await tx<{ user_a: string }[]>`
    delete from public.friendships
     where user_a = ${userA}
       and user_b = ${userB}
       and status = 'pending'
       and requested_by = ${requestedBy}
    returning user_a`;
  return rows.length > 0;
}

export async function deleteAcceptedFriendship(
  tx: Tx,
  userA: string,
  userB: string,
): Promise<boolean> {
  const rows = await tx<{ user_a: string }[]>`
    delete from public.friendships
     where user_a = ${userA}
       and user_b = ${userB}
       and status = 'accepted'
    returning user_a`;
  return rows.length > 0;
}

export async function deleteAnyFriendship(tx: Tx, userA: string, userB: string): Promise<void> {
  await tx`
    delete from public.friendships
     where user_a = ${userA} and user_b = ${userB}`;
}

export async function insertBlock(
  tx: Tx,
  reporterId: string,
  targetId: string,
  now: string,
): Promise<void> {
  await tx`
    insert into public.blocks_reports (reporter_id, target_id, kind, created_at)
    values (${reporterId}, ${targetId}, 'block', ${now})
    on conflict (reporter_id, target_id) where kind = 'block' do nothing`;
}

export async function deleteBlock(tx: Tx, reporterId: string, targetId: string): Promise<void> {
  await tx`
    delete from public.blocks_reports
     where reporter_id = ${reporterId}
       and target_id = ${targetId}
       and kind = 'block'`;
}

export async function insertReport(
  tx: Tx,
  reporterId: string,
  targetId: string,
  reason: ReportReason,
  note: string | null,
  now: string,
): Promise<void> {
  await tx`
    insert into public.blocks_reports (reporter_id, target_id, kind, reason, note, created_at)
    values (${reporterId}, ${targetId}, 'report', ${reason}, ${note}, ${now})`;
}
