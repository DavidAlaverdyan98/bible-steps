// GENERATED – do not edit. Copied from src/domain/challenge.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import {
  CHALLENGE_DAYS,
  CHALLENGE_MAX_MEMBERS,
  CHALLENGE_MIN_MEMBERS,
  CHALLENGE_PRACTICE_MIN_ITEMS,
  CHALLENGE_TARGETS,
  LATE_WINDOW_HOURS,
  MAX_ACTIVE_CHALLENGES,
  type ChallengeTarget,
} from './config.ts';

/* Weekly group challenges (R38, R39, D21, D78): what earns a point, the week, and the limits.
   Pure: the server recounts points with these, and the phone uses them for its preview. */

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

/** What a challenge needs to know about one stored result. */
export type ChallengeResult = {
  kind: 'lesson' | 'practice';
  status: 'accepted' | 'progress_only' | 'rejected';
  isRepeat: boolean;
  finishedAt: string;
  /** Distinct exercises of a lesson, or items answered in a Practice session. */
  itemCount: number;
  /** D104: finished before the account was made (flag `before_account`): never a point. */
  beforeAccount?: boolean;
};

/** The fixed week, as instants (D78): the same for every member in every time zone. */
export type ChallengeWindow = { startsAt: string; endsAt: string };

export type MemberState = { status: 'invited' | 'joined' | 'left'; joinedAt: string | null };

/** D21: starts at creation and ends exactly 7 × 24 hours later. */
export function challengeWindow(createdAt: string): ChallengeWindow {
  const start = Date.parse(createdAt);
  return {
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + CHALLENGE_DAYS * MS_PER_DAY).toISOString(),
  };
}

/**
 * R39, D21, D78: 1 for an accepted first completion of a lesson or an accepted Practice session of
 * at least 6 items, finished inside the window and not before the member joined; else 0. A result
 * from before the account never counts (D104).
 */
export function pointsFor(
  result: ChallengeResult,
  challenge: ChallengeWindow,
  member: MemberState,
): 0 | 1 {
  if (member.status !== 'joined' || member.joinedAt === null) return 0;
  if (result.status !== 'accepted') return 0;
  if (result.beforeAccount === true) return 0;
  if (result.kind === 'lesson' && result.isRepeat) return 0;
  if (result.kind === 'practice' && result.itemCount < CHALLENGE_PRACTICE_MIN_ITEMS) return 0;
  const finished = Date.parse(result.finishedAt);
  if (Number.isNaN(finished)) return 0;
  const from = Math.max(Date.parse(challenge.startsAt), Date.parse(member.joinedAt));
  return finished >= from && finished < Date.parse(challenge.endsAt) ? 1 : 0;
}

/** D78: a member's points, recounted from all their results (never added up as they arrive). */
export function memberPoints(
  results: readonly ChallengeResult[],
  challenge: ChallengeWindow,
  member: MemberState,
): number {
  let total = 0;
  for (const r of results) total += pointsFor(r, challenge, member);
  return total;
}

export type ChallengeProgress = { total: number; target: number; reached: boolean; fraction: number };

/** R38: the group's shared total against its target; the bar stops at full. */
export function challengeProgress(target: number, points: readonly number[]): ChallengeProgress {
  const total = points.reduce((a, b) => a + b, 0);
  return {
    total,
    target,
    reached: total >= target,
    fraction: target > 0 ? Math.min(1, total / target) : 0,
  };
}

/** D78, R31: results finished in the week can still arrive up to 48 hours after its end. */
export function isRecounting(challenge: ChallengeWindow, now: string): boolean {
  return Date.parse(now) < Date.parse(challenge.endsAt) + LATE_WINDOW_HOURS * MS_PER_HOUR;
}

export type TimeLeft =
  | { kind: 'days'; days: number }
  | { kind: 'last_day'; endsAt: string }
  | { kind: 'ended' };

/** S23: whole days left (a started day counts); under 24 hours is the last day. */
export function timeLeft(challenge: ChallengeWindow, now: string): TimeLeft {
  const left = Date.parse(challenge.endsAt) - Date.parse(now);
  if (left <= 0) return { kind: 'ended' };
  if (left <= MS_PER_DAY) return { kind: 'last_day', endsAt: challenge.endsAt };
  return { kind: 'days', days: Math.ceil(left / MS_PER_DAY) };
}

/** D21, D78: counts toward the 3-challenge limit: joined, and the week not over. */
export function isActiveMembership(
  member: MemberState,
  challenge: ChallengeWindow,
  now: string,
): boolean {
  return member.status === 'joined' && Date.parse(now) < Date.parse(challenge.endsAt);
}

/** D21: may this person be in one more active challenge? */
export function canHoldAnother(activeCount: number): boolean {
  return activeCount < MAX_ACTIVE_CHALLENGES;
}

/**
 * R38, D21: may `adding` more people be invited when `present` (joined + invited, the creator
 * included) are already in? A challenge never has fewer than 2 or more than 5.
 */
export function hasRoomFor(present: number, adding: number): boolean {
  const after = present + adding;
  return adding > 0 && after >= CHALLENGE_MIN_MEMBERS && after <= CHALLENGE_MAX_MEMBERS;
}

/** S24, D78: one of the targets the app offers. */
export function isChallengeTarget(n: number): n is ChallengeTarget {
  return (CHALLENGE_TARGETS as readonly number[]).includes(n);
}

/**
 * D38, D78: join order, never points. Joined members by join time (the creator joins first), then
 * pending invitations by invite time.
 */
export function orderMembers<T extends { joinedAt: string | null; invitedAt: string }>(
  members: readonly T[],
): T[] {
  const key = (m: T) => (m.joinedAt === null ? 1 : 0);
  return [...members].sort(
    (a, b) =>
      key(a) - key(b) ||
      Date.parse(a.joinedAt ?? a.invitedAt) - Date.parse(b.joinedAt ?? b.invitedAt) ||
      Date.parse(a.invitedAt) - Date.parse(b.invitedAt),
  );
}
