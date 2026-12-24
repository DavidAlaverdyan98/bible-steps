import type { TransactionSql } from './deps.ts';
import { CHALLENGE_SHOW_ENDED_DAYS, LATE_WINDOW_HOURS } from './domain/config.ts';
import { challengeProgress, isRecounting, memberPoints, orderMembers } from './domain/challenge.ts';
import * as ci from './challenge_invites.ts';
import * as cs from './challenge_store.ts';

/* Challenge logic the functions share (R38, R39, D21, D78): the recount in `sync`, the summaries
   the phone shows, and the invitations a block or an unfriending cancels. */

type Tx = TransactionSql;

const MS_PER_HOUR = 3_600_000;

/** One member as another member sees them: never streak or courses (D78). */
export type MemberSummary = {
  /** Opaque, only for Block and Report on S23 (D78). */
  userId: string;
  username: string | null;
  avatarId: string | null;
  /** D92: an active supporter who shows the badge; false tells nothing more. */
  supporter: boolean;
  points: number;
  status: 'joined' | 'invited';
  isMe: boolean;
};

export type ChallengeSummary = {
  id: string;
  target: number;
  startsAt: string;
  endsAt: string;
  /** `completed` once the group reached the target; the phone derives "ended" from `endsAt`. */
  status: 'active' | 'completed';
  myStatus: 'joined' | 'invited';
  /** When the viewer joined (null while invited): the phone's preview counts only later results. */
  myJoinedAt: string | null;
  createdByMe: boolean;
  creator: { username: string | null; avatarId: string | null; supporter: boolean } | null;
  /** Everyone who joined or left, hidden members included (D78). */
  total: number;
  /** People joined or invited, hidden ones included (R38): creator only; null for non-creators (D78). */
  seats: number | null;
  /** Friends who declined or left (cannot be re-invited, D78): creator only; empty for others. */
  leftUserIds: string[];
  /** Join order, never points (D38); pending invitations only for the creator. */
  members: MemberSummary[];
};

const hoursBefore = (iso: string, hours: number) =>
  new Date(Date.parse(iso) - hours * MS_PER_HOUR).toISOString();

/**
 * D78: the user's points in each joined challenge still counting, recounted from their results;
 * then each challenge reaching its target moves to `completed`, once. Returns those IDs (for the
 * single push of Task 4.6). Runs inside sync, after the user's lock.
 */
export async function recountPoints(tx: Tx, userId: string, now: string): Promise<string[]> {
  const ids = await cs.readMyChallengeIds(tx, userId, hoursBefore(now, LATE_WINDOW_HOURS), [
    'joined',
  ]);
  const challenges = await cs.lockChallenges(tx, ids);
  const members = await cs.readMembers(tx, ids);
  const completed: string[] = [];
  for (const c of challenges) {
    if (!isRecounting(c, now)) continue;
    const mine = members.find((m) => m.challengeId === c.id && m.userId === userId);
    if (!mine || mine.status !== 'joined') continue;
    const results = await cs.readResultsBetween(tx, userId, c.startsAt, c.endsAt);
    const points = memberPoints(results, c, mine);
    if (points !== mine.points) await cs.setPoints(tx, c.id, userId, points);
    mine.points = points;
    const counted = members.filter((m) => m.challengeId === c.id && m.status !== 'invited');
    const progress = challengeProgress(
      c.target,
      counted.map((m) => m.points),
    );
    if (c.status === 'active' && progress.reached && (await cs.markCompleted(tx, c.id))) {
      completed.push(c.id);
    }
  }
  return completed;
}

/**
 * D78: may `userId` be in this challenge with the others? The creator must still be in it and a
 * friend, and nobody joined or invited may have a block with this person, either way.
 */
export function invitationValid(
  challenge: cs.ChallengeRow,
  members: readonly cs.MemberRow[],
  userId: string,
  friendsWithCreator: boolean,
  blocks: ReadonlySet<string>,
  now: string,
): boolean {
  if (Date.parse(now) >= Date.parse(challenge.endsAt)) return false;
  const creator = challenge.createdBy;
  if (creator === null || !friendsWithCreator) return false;
  const present = members.filter(
    (m) => m.challengeId === challenge.id && m.status !== 'left' && m.userId !== userId,
  );
  if (!present.some((m) => m.userId === creator && m.status === 'joined')) {
    return false;
  }
  return !present.some((m) => blocks.has(cs.pairKey(m.userId, userId)));
}

/** The summaries the phone shows: joined (ended ones for 7 days) and valid invitations. */
export async function summariesFor(tx: Tx, viewerId: string, now: string) {
  const since = hoursBefore(now, CHALLENGE_SHOW_ENDED_DAYS * 24);
  const ids = await cs.readMyChallengeIds(tx, viewerId, since);
  return buildSummaries(tx, viewerId, ids, now);
}

export async function summaryOf(
  tx: Tx,
  viewerId: string,
  challengeId: string,
  now: string,
): Promise<ChallengeSummary | null> {
  return (await buildSummaries(tx, viewerId, [challengeId], now))[0] ?? null;
}

async function buildSummaries(
  tx: Tx,
  viewerId: string,
  ids: readonly string[],
  now: string,
): Promise<ChallengeSummary[]> {
  const challenges = await cs.readChallenges(tx, ids);
  const members = await cs.readMembers(tx, ids);
  const people = [...new Set([viewerId, ...members.map((m) => m.userId)])];
  const blocks = await cs.blockedPairs(tx, people);
  const identities = await cs.readIdentities(tx, people);
  const out: ChallengeSummary[] = [];
  for (const c of challenges) {
    const own = members.filter((m) => m.challengeId === c.id);
    const me = own.find((m) => m.userId === viewerId);
    if (!me || me.status === 'left') continue;
    if (me.status === 'invited') {
      const friends = c.createdBy !== null && (await cs.areFriends(tx, c.createdBy, viewerId));
      if (!invitationValid(c, own, viewerId, friends, blocks, now)) continue;
    }
    const createdByMe = c.createdBy === viewerId;
    const visible = own.filter(
      (m) =>
        (m.status === 'joined' || (m.status === 'invited' && createdByMe)) &&
        (m.userId === viewerId || !blocks.has(cs.pairKey(m.userId, viewerId))),
    );
    // D78: a creator with a block either way is hidden too (no "started by" name).
    const creatorHidden =
      c.createdBy === null ||
      (c.createdBy !== viewerId && blocks.has(cs.pairKey(c.createdBy, viewerId)));
    const creator = creatorHidden || c.createdBy === null ? undefined : identities.get(c.createdBy);
    out.push({
      id: c.id,
      target: c.target,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      status: c.status === 'completed' ? 'completed' : 'active',
      myStatus: me.status,
      myJoinedAt: me.joinedAt,
      createdByMe,
      creator: creator
        ? { username: creator.username, avatarId: creator.avatarId, supporter: creator.supporter }
        : null,
      total: challengeProgress(
        c.target,
        own.filter((m) => m.status !== 'invited').map((m) => m.points),
      ).total,
      seats: createdByMe ? own.filter((m) => m.status !== 'left').length : null,
      leftUserIds: createdByMe
        ? own
            .filter((m) => m.status === 'left' && !blocks.has(cs.pairKey(m.userId, viewerId)))
            .map((m) => m.userId)
        : [],
      members: orderMembers(visible).map((m) => ({
        userId: m.userId,
        username: identities.get(m.userId)?.username ?? null,
        avatarId: identities.get(m.userId)?.avatarId ?? null,
        supporter: identities.get(m.userId)?.supporter ?? false,
        points: m.points,
        status: m.status === 'invited' ? 'invited' : 'joined',
        isMe: m.userId === viewerId,
      })),
    });
  }
  return out.sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt));
}

async function cancel(tx: Tx, rows: readonly { challengeId: string; userId: string }[]) {
  await cs.lockChallenges(tx, [...new Set(rows.map((r) => r.challengeId))]);
  for (const r of rows) await ci.deleteInvitation(tx, r.challengeId, r.userId);
}

/** D78: after a block, neither has a pending invitation to a challenge the other is in. */
export async function cancelInvitationsOnBlock(tx: Tx, a: string, b: string): Promise<void> {
  await cancel(tx, await ci.invitationsSharedWith(tx, a, b));
}

/** D78: an invitation needs the friendship with the creator; unfriending cancels it. */
export async function cancelInvitationsOnUnfriend(tx: Tx, a: string, b: string): Promise<void> {
  await cancel(tx, await ci.invitationsBetween(tx, a, b));
}
