import type { TransactionSql } from './deps.ts';
export { lockSocialUser, lockSocialUsers } from './social_lock.ts';
import type { ChallengeResult } from './domain/challenge.ts';

/* Every SQL query about challenges (R38, R39, D21, D78), shared by `sync`, `challenges` and
   `friends`. The direct connection bypasses RLS (D55), so each statement names its user.
   Lock order everywhere: the user's advisory lock, then challenge rows by ID (`for no key update`,
   which still lets member rows reference them), then member rows. */

type Tx = TransactionSql;

export type ChallengeRow = {
  id: string;
  createdBy: string | null;
  target: number;
  startsAt: string;
  endsAt: string;
  status: 'active' | 'completed' | 'ended';
};

export type MemberRow = {
  challengeId: string;
  userId: string;
  status: 'invited' | 'joined' | 'left';
  joinedAt: string | null;
  invitedAt: string;
  points: number;
};

type ChallengeDb = {
  id: string;
  created_by: string | null;
  target_points: number;
  starts_at: Date;
  ends_at: Date;
  status: ChallengeRow['status'];
};
type MemberDb = {
  challenge_id: string;
  user_id: string;
  status: MemberRow['status'];
  joined_at: Date | null;
  invited_at: Date;
  points: number;
};

const toChallenge = (r: ChallengeDb): ChallengeRow => ({
  id: r.id,
  createdBy: r.created_by,
  target: r.target_points,
  startsAt: r.starts_at.toISOString(),
  endsAt: r.ends_at.toISOString(),
  status: r.status,
});
const toMember = (r: MemberDb): MemberRow => ({
  challengeId: r.challenge_id,
  userId: r.user_id,
  status: r.status,
  joinedAt: r.joined_at?.toISOString() ?? null,
  invitedAt: r.invited_at.toISOString(),
  points: r.points,
});

/** Locks the challenges (sorted by ID, so two transactions never wait on each other in a ring). */
export async function lockChallenges(tx: Tx, ids: readonly string[]): Promise<ChallengeRow[]> {
  if (ids.length === 0) return [];
  const rows = await tx<ChallengeDb[]>`
    select id, created_by, target_points, starts_at, ends_at, status
      from public.challenges
     where id = any(${[...ids]}::uuid[])
     order by id
       for no key update`;
  return rows.map(toChallenge);
}

export async function readChallenges(tx: Tx, ids: readonly string[]): Promise<ChallengeRow[]> {
  if (ids.length === 0) return [];
  const rows = await tx<ChallengeDb[]>`
    select id, created_by, target_points, starts_at, ends_at, status
      from public.challenges
     where id = any(${[...ids]}::uuid[])`;
  return rows.map(toChallenge);
}

export async function readMembers(tx: Tx, challengeIds: readonly string[]): Promise<MemberRow[]> {
  if (challengeIds.length === 0) return [];
  const rows = await tx<MemberDb[]>`
    select challenge_id, user_id, status, joined_at, invited_at, points
      from public.challenge_members
     where challenge_id = any(${[...challengeIds]}::uuid[])`;
  return rows.map(toMember);
}

/** The user's joined or invited challenges that end after `since`. */
export async function readMyChallengeIds(
  tx: Tx,
  userId: string,
  since: string,
  statuses: readonly MemberRow['status'][] = ['joined', 'invited'],
): Promise<string[]> {
  const rows = await tx<{ id: string }[]>`
    select c.id
      from public.challenges c
      join public.challenge_members m on m.challenge_id = c.id
     where m.user_id = ${userId}
       and m.status = any(${[...statuses]}::text[])
       and c.ends_at > ${since}`;
  return rows.map((r) => r.id);
}

/** D21: challenges this user has joined whose week isn't over. */
export async function countActive(tx: Tx, userId: string, now: string): Promise<number> {
  const rows = await tx<{ n: number }[]>`
    select count(*)::int as n
      from public.challenge_members m
      join public.challenges c on c.id = m.challenge_id
     where m.user_id = ${userId}
       and m.status = 'joined'
       and c.ends_at > ${now}`;
  return rows[0]?.n ?? 0;
}

/** R39: the user's results finished inside [from, to), as the domain needs them. */
export async function readResultsBetween(
  tx: Tx,
  userId: string,
  from: string,
  to: string,
): Promise<ChallengeResult[]> {
  const rows = await tx<
    {
      kind: 'lesson' | 'practice';
      status: ChallengeResult['status'];
      is_repeat: boolean;
      finished_at: Date;
      exercise_count: number;
    }[]
  >`
    select kind, status, is_repeat, finished_at, exercise_count
      from public.lesson_results
     where user_id = ${userId}
       and finished_at >= ${from}
       and finished_at < ${to}`;
  return rows.map((r) => ({
    kind: r.kind,
    status: r.status,
    isRepeat: r.is_repeat,
    finishedAt: r.finished_at.toISOString(),
    itemCount: r.exercise_count,
  }));
}

export async function insertChallenge(
  tx: Tx,
  createdBy: string,
  target: number,
  startsAt: string,
  endsAt: string,
): Promise<string> {
  const rows = await tx<{ id: string }[]>`
    insert into public.challenges (created_by, target_points, starts_at, ends_at)
    values (${createdBy}, ${target}, ${startsAt}, ${endsAt})
    returning id`;
  const id = rows[0]?.id;
  if (!id) throw new Error('insert challenge returned nothing');
  return id;
}

export async function insertMember(
  tx: Tx,
  challengeId: string,
  userId: string,
  status: 'joined' | 'invited',
  now: string,
): Promise<void> {
  await tx`
    insert into public.challenge_members (challenge_id, user_id, status, joined_at, invited_at)
    values (${challengeId}, ${userId}, ${status}, ${status === 'joined' ? now : null}, ${now})`;
}

export async function setJoined(tx: Tx, challengeId: string, userId: string, now: string) {
  await tx`
    update public.challenge_members set status = 'joined', joined_at = ${now}
     where challenge_id = ${challengeId} and user_id = ${userId} and status = 'invited'`;
}

export async function setLeft(tx: Tx, challengeId: string, userId: string): Promise<void> {
  await tx`
    update public.challenge_members set status = 'left'
     where challenge_id = ${challengeId} and user_id = ${userId}`;
}

export async function setPoints(tx: Tx, challengeId: string, userId: string, points: number) {
  await tx`
    update public.challenge_members set points = ${points}
     where challenge_id = ${challengeId} and user_id = ${userId} and points <> ${points}`;
}

export async function markCompleted(tx: Tx, challengeId: string): Promise<boolean> {
  const rows = await tx`
    update public.challenges set status = 'completed'
     where id = ${challengeId} and status = 'active'
    returning id`;
  return rows.length > 0;
}

export async function deleteInvitations(tx: Tx, challengeId: string): Promise<void> {
  await tx`
    delete from public.challenge_members
     where challenge_id = ${challengeId} and status = 'invited'`;
}

export async function deleteChallenge(tx: Tx, challengeId: string): Promise<void> {
  await tx`delete from public.challenges where id = ${challengeId}`;
}

/** D78: deletes one person's invitation to each of these challenges. */
export async function deleteInvitation(tx: Tx, challengeId: string, userId: string) {
  await tx`
    delete from public.challenge_members
     where challenge_id = ${challengeId} and user_id = ${userId} and status = 'invited'`;
}

/** Accepted friends, either order. */
export async function areFriends(tx: Tx, a: string, b: string): Promise<boolean> {
  const [x, y] = a < b ? [a, b] : [b, a];
  const rows = await tx`
    select 1 from public.friendships
     where user_a = ${x} and user_b = ${y} and status = 'accepted'`;
  return rows.length > 0;
}

/** The pairs among `ids` with a block in either direction, as "a|b" with a < b. */
export async function blockedPairs(tx: Tx, ids: readonly string[]): Promise<Set<string>> {
  if (ids.length < 2) return new Set();
  const rows = await tx<{ reporter_id: string; target_id: string }[]>`
    select reporter_id, target_id
      from public.blocks_reports
     where kind = 'block'
       and reporter_id = any(${[...ids]}::uuid[])
       and target_id = any(${[...ids]}::uuid[])`;
  return new Set(rows.map((r) => pairKey(r.reporter_id, r.target_id)));
}

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export type Identity = { username: string | null; avatarId: string | null };

export async function readIdentities(
  tx: Tx,
  ids: readonly string[],
): Promise<Map<string, Identity>> {
  if (ids.length === 0) return new Map();
  const rows = await tx<{ user_id: string; username: string | null; avatar_id: string | null }[]>`
    select user_id, username::text as username, avatar_id
      from public.profiles
     where user_id = any(${[...ids]}::uuid[])`;
  return new Map(rows.map((r) => [r.user_id, { username: r.username, avatarId: r.avatar_id }]));
}

/** D78: the user's challenge creates and invites in the past hour. */
export async function readRecentChallengeActions(tx: Tx, userId: string, since: string) {
  const rows = await tx<{ created_at: Date }[]>`
    select created_at from public.social_rate_events
     where user_id = ${userId} and kind = 'challenge' and created_at > ${since}`;
  return rows.map((r) => r.created_at.toISOString());
}

/** Records one create or invite, pruning this user's older challenge events. */
export async function recordChallengeAction(tx: Tx, userId: string, now: string, since: string) {
  await tx`
    delete from public.social_rate_events
     where user_id = ${userId} and kind = 'challenge' and created_at <= ${since}`;
  await tx`
    insert into public.social_rate_events (user_id, kind, created_at)
    values (${userId}, 'challenge', ${now})`;
}

/** D78: pending invitations of one of the pair to a challenge the other is in (joined or invited). */
export async function invitationsSharedWith(
  tx: Tx,
  a: string,
  b: string,
): Promise<{ challengeId: string; userId: string }[]> {
  const rows = await tx<{ challenge_id: string; user_id: string }[]>`
    select m1.challenge_id, m1.user_id
      from public.challenge_members m1
      join public.challenge_members m2 on m2.challenge_id = m1.challenge_id
     where m1.status = 'invited'
       and m2.status in ('joined', 'invited')
       and ((m1.user_id = ${a} and m2.user_id = ${b}) or (m1.user_id = ${b} and m2.user_id = ${a}))`;
  return rows.map((r) => ({ challengeId: r.challenge_id, userId: r.user_id }));
}

/** D78: pending invitations sent by one of the pair (the creator) to the other. */
export async function invitationsBetween(
  tx: Tx,
  a: string,
  b: string,
): Promise<{ challengeId: string; userId: string }[]> {
  const rows = await tx<{ challenge_id: string; user_id: string }[]>`
    select m.challenge_id, m.user_id
      from public.challenge_members m
      join public.challenges c on c.id = m.challenge_id
     where m.status = 'invited'
       and ((c.created_by = ${a} and m.user_id = ${b}) or (c.created_by = ${b} and m.user_id = ${a}))`;
  return rows.map((r) => ({ challengeId: r.challenge_id, userId: r.user_id }));
}
