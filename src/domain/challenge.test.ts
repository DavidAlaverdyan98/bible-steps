import * as fc from 'fast-check';

import {
  CHALLENGE_DAYS,
  CHALLENGE_MAX_MEMBERS,
  CHALLENGE_PRACTICE_MIN_ITEMS,
  CHALLENGE_TARGETS,
  MAX_ACTIVE_CHALLENGES,
} from './config.ts';
import {
  canHoldAnother,
  challengeProgress,
  challengeWindow,
  hasRoomFor,
  isActiveMembership,
  isChallengeTarget,
  isRecounting,
  memberPoints,
  orderMembers,
  pointsFor,
  timeLeft,
  type ChallengeResult,
  type MemberState,
} from './challenge.ts';

const created = '2026-12-14T10:00:00.000Z';
const window = challengeWindow(created);
const joinedAtStart: MemberState = { status: 'joined', joinedAt: created };
const joinedLater: MemberState = { status: 'joined', joinedAt: '2026-12-16T10:00:00.000Z' };

const lesson = (over: Partial<ChallengeResult> = {}): ChallengeResult => ({
  kind: 'lesson',
  status: 'accepted',
  isRepeat: false,
  finishedAt: '2026-12-17T09:00:00.000Z',
  itemCount: 8,
  ...over,
});
const practice = (over: Partial<ChallengeResult> = {}): ChallengeResult =>
  lesson({ kind: 'practice', itemCount: CHALLENGE_PRACTICE_MIN_ITEMS, ...over });

describe('challengeWindow', () => {
  it('D21: the window is exactly 7 × 24 hours from creation, whatever the time zones', () => {
    expect(CHALLENGE_DAYS).toBe(7);
    expect(window).toEqual({ startsAt: created, endsAt: '2026-12-21T10:00:00.000Z' });
  });

  it('D78: a creation time with an offset gives the same instants in UTC', () => {
    expect(challengeWindow('2026-12-14T14:00:00+04:00')).toEqual(window);
  });
});

describe('pointsFor', () => {
  it('R39: an accepted first completion of a lesson earns 1 point', () => {
    expect(pointsFor(lesson(), window, joinedAtStart)).toBe(1);
  });

  it('R39: repeating a lesson already finished earns no point (D9)', () => {
    expect(pointsFor(lesson({ isRepeat: true }), window, joinedAtStart)).toBe(0);
  });

  it('R39: only accepted results count; progress_only and rejected earn nothing (D11, D71)', () => {
    expect(pointsFor(lesson({ status: 'progress_only' }), window, joinedAtStart)).toBe(0);
    expect(pointsFor(lesson({ status: 'rejected' }), window, joinedAtStart)).toBe(0);
    expect(pointsFor(practice({ status: 'progress_only' }), window, joinedAtStart)).toBe(0);
  });

  it('D104: a result from before the account never earns a point', () => {
    expect(pointsFor(lesson({ beforeAccount: true }), window, joinedAtStart)).toBe(0);
    expect(pointsFor(practice({ beforeAccount: true }), window, joinedAtStart)).toBe(0);
    expect(pointsFor(lesson({ beforeAccount: false }), window, joinedAtStart)).toBe(1);
  });

  it('D21: an accepted Practice session earns 1 point', () => {
    expect(pointsFor(practice(), window, joinedAtStart)).toBe(1);
  });

  it('D78: a Practice session under 6 items earns no point', () => {
    expect(CHALLENGE_PRACTICE_MIN_ITEMS).toBe(6);
    expect(pointsFor(practice({ itemCount: 5 }), window, joinedAtStart)).toBe(0);
    expect(pointsFor(practice({ itemCount: 1 }), window, joinedAtStart)).toBe(0);
  });

  it('D78: the item minimum is for Practice only, not lessons', () => {
    expect(pointsFor(lesson({ itemCount: 2 }), window, joinedAtStart)).toBe(1);
  });

  it('D21: a result finished before the member joined earns nothing', () => {
    const before = lesson({ finishedAt: '2026-12-15T23:59:59.999Z' });
    expect(pointsFor(before, window, joinedLater)).toBe(0);
    expect(pointsFor(lesson({ finishedAt: joinedLater.joinedAt ?? '' }), window, joinedLater)).toBe(
      1,
    );
  });

  it('D21: only results inside [starts_at, ends_at) count', () => {
    expect(pointsFor(lesson({ finishedAt: created }), window, joinedAtStart)).toBe(1);
    const justBefore = '2026-12-14T09:59:59.999Z';
    expect(pointsFor(lesson({ finishedAt: justBefore }), window, joinedAtStart)).toBe(0);
    expect(pointsFor(lesson({ finishedAt: window.endsAt }), window, joinedAtStart)).toBe(0);
    const lastMs = '2026-12-21T09:59:59.999Z';
    expect(pointsFor(lesson({ finishedAt: lastMs }), window, joinedAtStart)).toBe(1);
  });

  it('D78: invited and left members are not counted', () => {
    expect(pointsFor(lesson(), window, { status: 'invited', joinedAt: null })).toBe(0);
    expect(pointsFor(lesson(), window, { status: 'left', joinedAt: created })).toBe(0);
  });

  it('D78: an unreadable finish time earns nothing', () => {
    expect(pointsFor(lesson({ finishedAt: 'not a time' }), window, joinedAtStart)).toBe(0);
  });
});

describe('memberPoints', () => {
  it('D21: sums the points of a member, skipping repeats and results before joining', () => {
    const results = [
      lesson({ finishedAt: '2026-12-15T08:00:00.000Z' }), // before joining
      lesson(),
      lesson({ isRepeat: true }),
      practice(),
      practice({ itemCount: 3 }),
      lesson({ status: 'progress_only' }),
    ];
    expect(memberPoints(results, window, joinedLater)).toBe(2);
    expect(memberPoints(results, window, joinedAtStart)).toBe(3);
  });

  it('D78: the recount does not depend on the order the results arrive in', () => {
    const arb = fc.array(
      fc.record({
        kind: fc.constantFrom('lesson' as const, 'practice' as const),
        status: fc.constantFrom('accepted' as const, 'progress_only' as const, 'rejected' as const),
        isRepeat: fc.boolean(),
        finishedAt: fc
          .integer({ min: Date.parse('2026-12-10T00:00:00Z'), max: Date.parse('2026-12-25T00:00:00Z') })
          .map((ms) => new Date(ms).toISOString()),
        itemCount: fc.integer({ min: 0, max: 30 }),
      }),
      { maxLength: 40 },
    );
    fc.assert(
      fc.property(arb, (results) => {
        const forward = memberPoints(results, window, joinedLater);
        const backward = memberPoints([...results].reverse(), window, joinedLater);
        expect(forward).toBe(backward);
        expect(forward).toBeLessThanOrEqual(results.length);
      }),
    );
  });
});

describe('challengeProgress', () => {
  it('R38: the shared total against the target, the bar capped at full', () => {
    expect(challengeProgress(30, [5, 8, 5])).toEqual({ total: 18, target: 30, reached: false, fraction: 0.6 });
    expect(challengeProgress(10, [7, 6])).toEqual({ total: 13, target: 10, reached: true, fraction: 1 });
    expect(challengeProgress(10, [])).toEqual({ total: 0, target: 10, reached: false, fraction: 0 });
  });
});

describe('the week and its limits', () => {
  it('D78: points are recounted until 48 hours after the end (R31)', () => {
    expect(isRecounting(window, '2026-12-21T09:00:00.000Z')).toBe(true);
    expect(isRecounting(window, '2026-12-23T09:59:59.000Z')).toBe(true);
    expect(isRecounting(window, '2026-12-23T10:00:00.000Z')).toBe(false);
  });

  it('D78: days left counts whole days started; under a day is the last day', () => {
    expect(timeLeft(window, created)).toEqual({ kind: 'days', days: 7 });
    expect(timeLeft(window, '2026-12-18T10:00:00.000Z')).toEqual({ kind: 'days', days: 3 });
    expect(timeLeft(window, '2026-12-18T09:00:00.000Z')).toEqual({ kind: 'days', days: 4 });
    expect(timeLeft(window, '2026-12-20T10:00:00.000Z')).toEqual({
      kind: 'last_day',
      endsAt: window.endsAt,
    });
    expect(timeLeft(window, window.endsAt)).toEqual({ kind: 'ended' });
  });

  it('D21: a membership is active while joined and before the end', () => {
    expect(isActiveMembership(joinedAtStart, window, '2026-12-20T00:00:00.000Z')).toBe(true);
    expect(isActiveMembership(joinedAtStart, window, window.endsAt)).toBe(false);
    expect(isActiveMembership({ status: 'invited', joinedAt: null }, window, created)).toBe(false);
    expect(isActiveMembership({ status: 'left', joinedAt: created }, window, created)).toBe(false);
  });

  it('D21: at most 3 active challenges per person', () => {
    expect(MAX_ACTIVE_CHALLENGES).toBe(3);
    expect(canHoldAnother(2)).toBe(true);
    expect(canHoldAnother(3)).toBe(false);
  });

  it('D21: 2–5 people including the creator, joined and invited together', () => {
    expect(CHALLENGE_MAX_MEMBERS).toBe(5);
    expect(hasRoomFor(1, 4)).toBe(true);
    expect(hasRoomFor(1, 5)).toBe(false);
    expect(hasRoomFor(4, 1)).toBe(true);
    expect(hasRoomFor(5, 1)).toBe(false);
    // R38: a challenge needs at least one friend besides the creator.
    expect(hasRoomFor(1, 0)).toBe(false);
  });

  it('D78: only the targets on S24 are allowed', () => {
    for (const t of CHALLENGE_TARGETS) expect(isChallengeTarget(t)).toBe(true);
    expect(isChallengeTarget(0)).toBe(false);
    expect(isChallengeTarget(25)).toBe(false);
    expect(isChallengeTarget(500)).toBe(false);
  });
});

describe('orderMembers', () => {
  it('D38: members are sorted by join time, never by points; invited ones last by invite time', () => {
    const members = [
      { id: 'c', points: 9, joinedAt: '2026-12-15T00:00:00.000Z', invitedAt: '2026-12-14T10:00:00.000Z' },
      { id: 'x', points: 0, joinedAt: null, invitedAt: '2026-12-14T11:00:00.000Z' },
      { id: 'a', points: 1, joinedAt: created, invitedAt: created },
      { id: 'w', points: 0, joinedAt: null, invitedAt: '2026-12-14T10:30:00.000Z' },
      { id: 'b', points: 20, joinedAt: '2026-12-14T12:00:00.000Z', invitedAt: created },
    ];
    expect(orderMembers(members).map((m) => m.id)).toEqual(['a', 'b', 'c', 'w', 'x']);
  });
});
