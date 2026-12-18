import * as cs from '../_shared/challenge_store.ts';
import { invitationValid, summariesFor, summaryOf } from '../_shared/challenges.ts';
import type { TransactionSql } from '../_shared/deps.ts';
import { canHoldAnother, challengeWindow, hasRoomFor } from '../_shared/domain/challenge.ts';
import { MAX_CHALLENGE_ACTIONS_PER_HOUR } from '../_shared/domain/config.ts';
import { isRateLimited } from '../_shared/domain/friends.ts';
import type { Outcome } from '../_shared/endpoint.ts';
import { joinNotices, noticesSafely } from '../_shared/push.ts';
import * as sharedStore from '../_shared/store.ts';
import type { ChallengesRequest, ChallengesResponse } from './schema.ts';

/* POST /functions/v1/challenges: list, create, invite, join and leave (R38, R39, D21, D78).
   Every action takes the caller's social lock, then the challenge row (lock order in
   challenge_store.ts). Errors never say whether a block is the reason (D78). */

type Tx = TransactionSql;
type Reply = Promise<Outcome<ChallengesResponse>>;

const MS_PER_HOUR = 3_600_000;

const fail = (status: number, code: string, message: string): Outcome<never> => ({
  ok: false,
  status,
  code,
  message,
});
/** Unknown challenge, not a friend, not the creator, a block, or an invitation no longer valid. */
const NOT_AVAILABLE = fail(404, 'not_available', 'This challenge is not available.');
const TOO_MANY = fail(409, 'too_many_challenges', 'You are already in 3 challenges.');
const FULL = fail(409, 'challenge_full', 'A challenge has at most 5 people.');
const ENDED = fail(409, 'challenge_ended', 'This challenge has ended.');
const RATE_LIMITED = fail(429, 'rate_limited', 'Too many requests. Try again later.');

export async function runChallenges(
  tx: Tx,
  userId: string,
  input: ChallengesRequest,
  now: string,
): Reply {
  const profile = await sharedStore.readProfile(tx, userId);
  if (!profile) return fail(404, 'no_profile', 'No profile.');
  if (!profile.consented) {
    return fail(403, 'consent_required', 'Accept the terms first.');
  }

  // Lock every user whose social/block state this action depends on, in ascending UUID order
  // before any challenge row lock (matches friends/handleBlock; prevents invite/block races).
  switch (input.action) {
    case 'list':
      await cs.lockSocialUser(tx, userId);
      return {
        ok: true,
        body: { challenges: await summariesFor(tx, userId, now) },
      };
    case 'create':
      await cs.lockSocialUsers(tx, [userId, ...input.friendIds]);
      return create(tx, userId, input.target, input.friendIds, now);
    case 'invite':
      await cs.lockSocialUsers(tx, [userId, input.friendId]);
      return invite(tx, userId, input.challengeId, input.friendId, now);
    case 'join':
      await cs.lockSocialUser(tx, userId);
      return join(tx, userId, input.challengeId, now);
    case 'leave':
      await cs.lockSocialUser(tx, userId);
      return leave(tx, userId, input.challengeId);
  }
}

async function rateLimited(tx: Tx, userId: string, now: string): Promise<boolean> {
  const since = new Date(Date.parse(now) - MS_PER_HOUR).toISOString();
  const recent = await cs.readRecentChallengeActions(tx, userId, since);
  if (isRateLimited(recent, now, 1, MAX_CHALLENGE_ACTIONS_PER_HOUR)) {
    return true;
  }
  await cs.recordChallengeAction(tx, userId, now, since);
  return false;
}

async function withSummary(tx: Tx, userId: string, id: string, now: string): Reply {
  const challenge = await summaryOf(tx, userId, id, now);
  return challenge ? { ok: true, body: { challenge } } : NOT_AVAILABLE;
}

async function create(
  tx: Tx,
  userId: string,
  target: number,
  friendIds: readonly string[],
  now: string,
): Reply {
  const friends = [...new Set(friendIds)];
  if (friends.includes(userId)) return NOT_AVAILABLE;
  if (!hasRoomFor(1, friends.length)) return FULL;
  // D76, D78: refusals count too, so nobody can probe who blocked whom.
  if (await rateLimited(tx, userId, now)) return RATE_LIMITED;
  if (!canHoldAnother(await cs.countActive(tx, userId, now))) return TOO_MANY;
  for (const f of friends) {
    if (!(await cs.areFriends(tx, userId, f))) return NOT_AVAILABLE;
  }
  // D78: two people with a block either way are never put in the same new challenge.
  if ((await cs.blockedPairs(tx, [userId, ...friends])).size > 0) {
    return NOT_AVAILABLE;
  }

  const { startsAt, endsAt } = challengeWindow(now);
  const id = await cs.insertChallenge(tx, userId, target, startsAt, endsAt);
  await cs.insertMember(tx, id, userId, 'joined', now);
  for (const f of friends) await cs.insertMember(tx, id, f, 'invited', now);
  return withSummary(tx, userId, id, now);
}

async function invite(
  tx: Tx,
  userId: string,
  challengeId: string,
  friendId: string,
  now: string,
): Reply {
  const [c] = await cs.lockChallenges(tx, [challengeId]);
  if (!c || c.createdBy !== userId || friendId === userId) return NOT_AVAILABLE;
  const members = await cs.readMembers(tx, [challengeId]);
  const me = members.find((m) => m.userId === userId);
  if (me?.status !== 'joined') return NOT_AVAILABLE;
  if (Date.parse(now) >= Date.parse(c.endsAt)) return ENDED;
  if (await rateLimited(tx, userId, now)) return RATE_LIMITED; // refusals count too (D76, D78)
  const existing = members.find((m) => m.userId === friendId);
  // Asking again changes nothing; someone who declined or left is never asked again (D78).
  if (existing && existing.status !== 'left') {
    return withSummary(tx, userId, challengeId, now);
  }
  if (existing || !(await cs.areFriends(tx, userId, friendId))) {
    return NOT_AVAILABLE;
  }
  const present = members.filter((m) => m.status !== 'left').map((m) => m.userId);
  if (!hasRoomFor(present.length, 1)) return FULL;
  const blocks = await cs.blockedPairs(tx, [friendId, ...present]);
  if (present.some((p) => blocks.has(cs.pairKey(p, friendId)))) {
    return NOT_AVAILABLE;
  }

  await cs.insertMember(tx, challengeId, friendId, 'invited', now);
  return withSummary(tx, userId, challengeId, now);
}

async function join(tx: Tx, userId: string, challengeId: string, now: string): Reply {
  const [c] = await cs.lockChallenges(tx, [challengeId]);
  if (!c) return NOT_AVAILABLE;
  const members = await cs.readMembers(tx, [challengeId]);
  const me = members.find((m) => m.userId === userId);
  if (me?.status === 'joined') return withSummary(tx, userId, challengeId, now);
  if (me?.status !== 'invited') return NOT_AVAILABLE;
  if (Date.parse(now) >= Date.parse(c.endsAt)) return ENDED;
  const friends = c.createdBy !== null && (await cs.areFriends(tx, c.createdBy, userId));
  const blocks = await cs.blockedPairs(
    tx,
    members.map((m) => m.userId),
  );
  if (!invitationValid(c, members, userId, friends, blocks, now)) {
    return NOT_AVAILABLE;
  }
  if (!canHoldAnother(await cs.countActive(tx, userId, now))) return TOO_MANY;

  await cs.setJoined(tx, challengeId, userId, now);
  const reply = await withSummary(tx, userId, challengeId, now);
  // R40: one notice to the creator, sent after the commit; joining twice never gets here (D79).
  if (!reply.ok) return reply;
  const pushes = await noticesSafely(tx, (sp) => joinNotices(sp, challengeId, c.createdBy, userId));
  return { ...reply, pushes };
}

/** Leave, or decline an invitation (D78): points stay in the total; no way back in. */
async function leave(tx: Tx, userId: string, challengeId: string): Reply {
  const [c] = await cs.lockChallenges(tx, [challengeId]);
  if (!c) return NOT_AVAILABLE;
  const members = await cs.readMembers(tx, [challengeId]);
  const me = members.find((m) => m.userId === userId);
  if (!me || me.status === 'left') return NOT_AVAILABLE;

  await cs.setLeft(tx, challengeId, userId);
  if (me.status === 'joined' && c.createdBy === userId) {
    await cs.deleteInvitations(tx, challengeId);
  }
  const othersJoined = members.some((m) => m.userId !== userId && m.status === 'joined');
  if (!othersJoined) await cs.deleteChallenge(tx, challengeId);
  return { ok: true, body: { left: true } };
}
