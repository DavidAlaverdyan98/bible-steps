import type { TransactionSql } from '../_shared/deps.ts';
import { lockSocialUser } from '../_shared/social_lock.ts';
import {
  FRIEND_REQUEST_CANCEL_COOLDOWN_HOURS,
  FRIEND_REQUEST_DECLINE_COOLDOWN_DAYS,
  type ReportReason,
} from '../_shared/domain/config.ts';

/* Every SQL query for the `friends` Edge Function (D55: direct connection bypasses RLS, so every
   statement scopes explicitly by verified userId or canonical pair). */

type Tx = TransactionSql;
export type RateEventKind = 'request' | 'search' | 'decline' | 'cancel';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

/** Social advisory lock (namespace 1, shared with the challenges function). */
export { lockSocialUser };

/** Deadlock-free canonical pair lock: always locks the smaller lowercase UUID first. */
export async function lockSocialPair(tx: Tx, userA: string, userB: string): Promise<void> {
  const a = userA.toLowerCase();
  const b = userB.toLowerCase();
  const [first, second] = a < b ? [a, b] : [b, a];
  await lockSocialUser(tx, first);
  await lockSocialUser(tx, second);
}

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

export type InviteRow = {
  id: string;
  userId: string;
  expiresAt: string;
  uses: number;
  maxUses: number;
  revokedAt: string | null;
};

function toInviteRow(r: {
  id: string;
  user_id: string;
  expires_at: Date;
  uses: number;
  max_uses: number;
  revoked_at: Date | null;
}): InviteRow {
  return {
    id: r.id,
    userId: r.user_id,
    expiresAt: r.expires_at.toISOString(),
    uses: r.uses,
    maxUses: r.max_uses,
    revokedAt: r.revoked_at ? r.revoked_at.toISOString() : null,
  };
}

export async function insertInvite(
  tx: Tx,
  userId: string,
  tokenHash: string,
  createdAt: string,
  expiresAt: string,
  maxUses: number,
): Promise<InviteRow> {
  const rows = await tx<
    {
      id: string;
      user_id: string;
      expires_at: Date;
      uses: number;
      max_uses: number;
      revoked_at: Date | null;
    }[]
  >`
    insert into public.invites (token_hash, user_id, created_at, expires_at, uses, max_uses)
    values (${tokenHash}, ${userId}, ${createdAt}, ${expiresAt}, 0, ${maxUses})
    returning id, user_id, expires_at, uses, max_uses, revoked_at`;
  const r = rows[0];
  if (!r) throw new Error('insertInvite returned no row');
  return toInviteRow(r);
}

export async function revokeInvite(
  tx: Tx,
  userId: string,
  inviteId: string,
  now: string,
): Promise<boolean> {
  const rows = await tx<{ id: string }[]>`
    update public.invites
       set revoked_at = coalesce(revoked_at, ${now})
     where id = ${inviteId}
       and user_id = ${userId}
    returning id`;
  return rows.length > 0;
}

export async function findInviteByHash(
  tx: Tx,
  tokenHash: string,
  opts: { forUpdate?: boolean } = {},
): Promise<InviteRow | null> {
  const rows = opts.forUpdate
    ? await tx<
        {
          id: string;
          user_id: string;
          expires_at: Date;
          uses: number;
          max_uses: number;
          revoked_at: Date | null;
        }[]
      >`
        select id, user_id, expires_at, uses, max_uses, revoked_at
          from public.invites
         where token_hash = ${tokenHash}
         for update`
    : await tx<
        {
          id: string;
          user_id: string;
          expires_at: Date;
          uses: number;
          max_uses: number;
          revoked_at: Date | null;
        }[]
      >`
        select id, user_id, expires_at, uses, max_uses, revoked_at
          from public.invites
         where token_hash = ${tokenHash}`;
  return rows[0] ? toInviteRow(rows[0]) : null;
}

export async function incrementInviteUses(tx: Tx, inviteId: string): Promise<boolean> {
  const rows = await tx<{ id: string }[]>`
    update public.invites
       set uses = uses + 1
     where id = ${inviteId}
       and uses < max_uses
    returning id`;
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

export async function readRecentReportTimestamps(
  tx: Tx,
  reporterId: string,
  since: string,
): Promise<string[]> {
  const rows = await tx<{ created_at: Date }[]>`
    select created_at
      from public.blocks_reports
     where reporter_id = ${reporterId}
       and kind = 'report'
       and created_at > ${since}`;
  return rows.map((r) => r.created_at.toISOString());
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

export async function readRecentRateTimestamps(
  tx: Tx,
  userId: string,
  kind: 'request' | 'search',
  since: string,
): Promise<string[]> {
  const rows = await tx<{ created_at: Date }[]>`
    select created_at
      from public.social_rate_events
     where user_id = ${userId}
       and kind = ${kind}
       and created_at > ${since}`;
  return rows.map((r) => r.created_at.toISOString());
}

export async function readLastPairCooldown(
  tx: Tx,
  userId: string,
  targetId: string,
  kind: 'decline' | 'cancel',
): Promise<string | null> {
  const rows = await tx<{ created_at: Date }[]>`
    select created_at
      from public.social_rate_events
     where user_id = ${userId}
       and target_id = ${targetId}
       and kind = ${kind}
     order by created_at desc
     limit 1`;
  return rows[0] ? rows[0].created_at.toISOString() : null;
}

export async function recordRateEvent(
  tx: Tx,
  userId: string,
  kind: RateEventKind,
  targetId: string | null,
  now: string,
): Promise<void> {
  const nowMs = Date.parse(now);
  const cutoff1h = new Date(nowMs - MS_PER_HOUR).toISOString();
  const cutoffCancel = new Date(
    nowMs - FRIEND_REQUEST_CANCEL_COOLDOWN_HOURS * MS_PER_HOUR,
  ).toISOString();
  const cutoffDecline = new Date(
    nowMs - FRIEND_REQUEST_DECLINE_COOLDOWN_DAYS * MS_PER_DAY,
  ).toISOString();
  await tx`
    delete from public.social_rate_events
     where user_id = ${userId}
       and (
         (kind in ('request', 'search') and created_at <= ${cutoff1h})
         or (kind = 'cancel' and created_at <= ${cutoffCancel})
         or (kind = 'decline' and created_at <= ${cutoffDecline})
       )`;
  await tx`
    insert into public.social_rate_events (user_id, kind, target_id, created_at)
    values (${userId}, ${kind}, ${targetId}, ${now})`;
}
