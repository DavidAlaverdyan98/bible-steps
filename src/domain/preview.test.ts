import {
  doneLessonIds,
  keepResult,
  previewMinutes,
  previewStreak,
  studiedOn,
  type OfficialState,
} from './preview.ts';
import { localDate as d } from './time.ts';
import type { SessionResult } from './types.ts';

type R = Pick<SessionResult, 'localDate' | 'estMinutes' | 'sync' | 'finishedAt'> &
  Partial<Pick<SessionResult, 'courseId' | 'lessonId' | 'kind'>>;

const r = (date: string, minutes: number, sync: SessionResult['sync'] = 'pending'): R => ({
  localDate: d(date),
  estMinutes: minutes,
  sync,
  finishedAt: `${date}T10:00:00.000Z`,
});

const day = (date: string, minutes: number, sessions: number, protectedDate = false) => ({
  date: d(date),
  minutes,
  sessions,
  goalMinutes: 10,
  goalMet: minutes >= 10,
  protected: protectedDate,
});

/** The server's snapshot on the 20th: 6 days in a row up to the 19th, nothing yet today. */
function official(overrides: Partial<OfficialState> = {}): OfficialState {
  return {
    today: d('2027-01-20'),
    streak: { current: 6, longest: 6 },
    days: [day('2027-01-19', 12, 3), day('2027-01-20', 0, 0)],
    courses: [{ courseId: 'simple-bible', completedLessonIds: ['sb-1-01', 'sb-1-02'] }],
    ...overrides,
  };
}

function streakOf(...args: Parameters<typeof previewStreak>) {
  const s = previewStreak(...args);
  if (!s.ok) throw new Error(s.error.kind);
  return s.value;
}

describe('preview: the official snapshot plus what is not sent yet (R29, D60)', () => {
  it("R29: today's minutes are the official ones plus the unsent results", () => {
    const o = official({ days: [day('2027-01-20', 4, 1)] });
    const results = [
      r('2027-01-20', 3),
      r('2027-01-20', 5, 'local'),
      r('2027-01-20', 9, 'accepted'),
    ];
    // The accepted 9 minutes are already in the official 4.
    expect(previewMinutes(o, results, d('2027-01-20'))).toBe(12);
  });

  it('R29: a day the snapshot does not hold yet starts from 0', () => {
    expect(previewMinutes(official(), [r('2027-01-21', 3)], d('2027-01-21'))).toBe(3);
  });

  it('R29: with nothing unsent, the streak is the official one', () => {
    expect(streakOf(official(), [], d('2027-01-20'))).toEqual({
      current: 6,
      longest: 6,
      lastStreakDate: '2027-01-19',
    });
  });

  it('R10, D71: one unsent lesson today grows the streak, however short', () => {
    const s = streakOf(official(), [r('2027-01-20', 3)], d('2027-01-20'));
    expect([s.current, s.lastStreakDate]).toEqual([7, '2027-01-20']);
  });

  it('D71: today already counted officially is not counted twice', () => {
    const o = official({
      streak: { current: 7, longest: 7 },
      days: [day('2027-01-20', 3, 1)],
    });
    expect(streakOf(o, [r('2027-01-20', 5)], d('2027-01-20')).current).toBe(7);
  });

  it('D71: a day with official minutes but no session does not count', () => {
    // Not reachable today (minutes come only from sessions), but the replay reads sessions.
    const o = official({ days: [day('2027-01-20', 12, 0)] });
    expect(streakOf(o, [], d('2027-01-21')).current).toBe(0);
  });

  it('R11, D60: one day missed since the snapshot ends the streak in the preview', () => {
    // The phone is on the 21st; nothing was finished on the 20th.
    expect(streakOf(official(), [], d('2027-01-21')).current).toBe(0);
    expect(streakOf(official(), [r('2027-01-21', 4)], d('2027-01-21')).current).toBe(1);
  });

  it("R13, D60: the snapshot day's protected date still protects it", () => {
    const o = official({ days: [day('2027-01-19', 12, 3), day('2027-01-20', 0, 0, true)] });
    expect(streakOf(o, [r('2027-01-21', 4)], d('2027-01-21')).current).toBe(7);
  });

  it('D60: an unsent result from before the snapshot day adds no streak day', () => {
    const s = streakOf(official(), [r('2027-01-18', 20)], d('2027-01-20'));
    expect(s.current).toBe(6);
  });

  it("D11, D71: a result the server didn't accept adds no streak day", () => {
    const s = streakOf(official(), [r('2027-01-20', 4, 'progress_only')], d('2027-01-20'));
    expect(s.current).toBe(6);
  });

  describe('R30, D10, D71: a lesson the server will find too fast', () => {
    /** An unsent 6-exercise lesson on the 20th that took `seconds` (the limit is 30). */
    const timed = (seconds: number, sync: SessionResult['sync'] = 'pending') => {
      const finishedAt = '2027-01-20T10:00:00.000Z';
      return {
        ...r('2027-01-20', 4, sync),
        kind: 'lesson' as const,
        exerciseCount: 6,
        finishedAt,
        startedAt: new Date(Date.parse(finishedAt) - seconds * 1000).toISOString(),
      };
    };
    const on = d('2027-01-20');

    it('R30, D71: just under the limit adds no minutes, streak day or studied day', () => {
      expect(previewMinutes(official(), [timed(29.999)], on)).toBe(0);
      expect(streakOf(official(), [timed(29.999)], on).current).toBe(6);
      expect(studiedOn(official(), [timed(29.999)], on)).toBe(false);
      expect(studiedOn(null, [timed(29.999, 'local')], on)).toBe(false);
    });

    it('R30, D71: exactly at the limit counts as usual', () => {
      expect(previewMinutes(official(), [timed(30)], on)).toBe(4);
      expect(streakOf(official(), [timed(30)], on).current).toBe(7);
      expect(studiedOn(official(), [timed(30)], on)).toBe(true);
    });

    it('R29, D71: the streak stays the same once the server judges it', () => {
      // Before the sync the preview already leaves the quick lesson out…
      const before = streakOf(official(), [timed(20)], on).current;
      // …and after it the server's progress_only verdict changes nothing.
      const after = streakOf(official(), [timed(20, 'progress_only')], on).current;
      expect([before, after]).toEqual([6, 6]);
    });
  });

  it('D60: a phone clock behind the server shows the official streak', () => {
    expect(streakOf(official(), [r('2027-01-19', 20)], d('2027-01-19')).current).toBe(6);
  });

  it('R21, D71: today counts once the server accepted a session or one is waiting to be sent', () => {
    const on = d('2027-01-20');
    expect(studiedOn(official(), [], on)).toBe(false);
    expect(studiedOn(official({ days: [day('2027-01-20', 3, 1)] }), [], on)).toBe(true);
    expect(studiedOn(official(), [r('2027-01-20', 3, 'local')], on)).toBe(true);
    // Judged results are in the snapshot already; a refused one never counts.
    expect(studiedOn(official(), [r('2027-01-20', 3, 'accepted')], on)).toBe(false);
    expect(studiedOn(official(), [r('2027-01-20', 3, 'progress_only')], on)).toBe(false);
    expect(studiedOn(official(), [r('2027-01-19', 3, 'pending')], on)).toBe(false);
  });

  it('R21, D71: without an account, any finished lesson or Practice today counts', () => {
    expect(studiedOn(null, [r('2027-01-20', 3, 'local')], d('2027-01-20'))).toBe(true);
    expect(studiedOn(null, [], d('2027-01-20'))).toBe(false);
  });

  it('D16: finished lessons are the server list plus the ones on the phone', () => {
    const results = [
      {
        ...r('2027-01-20', 4),
        kind: 'lesson' as const,
        courseId: 'simple-bible',
        lessonId: 'sb-1-03',
      },
      { ...r('2027-01-20', 4), kind: 'lesson' as const, courseId: 'other', lessonId: 'o-1' },
    ];
    expect(doneLessonIds(official(), results, 'simple-bible')).toEqual([
      'sb-1-01',
      'sb-1-02',
      'sb-1-03',
    ]);
    expect(doneLessonIds(null, results, 'other')).toEqual(['o-1']);
  });

  it("D96: a lesson done from a person's page counts as done, also in a course not taken", () => {
    const official = { courses: [], completedLessonIds: ['db-18-02'] };
    expect(doneLessonIds(official, [], 'deeper-bible')).toEqual(['db-18-02']);
    expect(doneLessonIds({ courses: [] }, [], 'deeper-bible')).toEqual([]);
  });

  it('D60: synced results older than 60 days are pruned; unsent ones never', () => {
    const now = new Date('2027-03-22T10:00:00.000Z');
    expect(keepResult(r('2027-01-21', 4, 'accepted'), now)).toBe(true);
    expect(keepResult(r('2027-01-20', 4, 'accepted'), now)).toBe(false);
    expect(keepResult(r('2027-01-20', 4, 'progress_only'), now)).toBe(false);
    expect(keepResult(r('2026-01-01', 4, 'pending'), now)).toBe(true);
    expect(keepResult(r('2026-01-01', 4, 'local'), now)).toBe(true);
  });

  it('R10: with no streak yet, the first unsent lesson starts it', () => {
    const o = official({ days: [], streak: { current: 0, longest: 0 } });
    expect(streakOf(o, [r('2027-01-20', 3)], d('2027-01-20')).current).toBe(1);
  });
});

it('R29: todayMinutes is authoritative even without a matching history row', () => {
  const state = { ...official(), todayMinutes: 6, days: [] };
  expect(previewMinutes(state, [r('2027-01-20', 3)], d('2027-01-20'))).toBe(9);
  expect(previewMinutes(state, [], d('2027-01-21'))).toBe(0);
  expect(streakOf(state, [r('2027-01-20', 3)], d('2027-01-20')).current).toBe(6);
  expect(streakOf(state, [], d('2027-01-21')).current).toBe(6);
});
