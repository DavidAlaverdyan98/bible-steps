import { DEFAULT_GOAL } from './config.ts';
import {
  doneLessonIds,
  keepResult,
  previewMinutes,
  previewStreak,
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

const history = [{ from: d('2027-01-01'), minutes: 10 }];

/** The server's snapshot on the 20th: 6 days in a row up to the 19th, nothing yet today. */
function official(overrides: Partial<OfficialState> = {}): OfficialState {
  return {
    today: d('2027-01-20'),
    streak: { current: 6, longest: 6, graceDays: 0 },
    days: [
      { date: d('2027-01-19'), minutes: 12, goalMinutes: 10, goalMet: true, protected: false },
      { date: d('2027-01-20'), minutes: 4, goalMinutes: 10, goalMet: false, protected: false },
    ],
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
    const results = [
      r('2027-01-20', 3),
      r('2027-01-20', 5, 'local'),
      r('2027-01-20', 9, 'accepted'),
    ];
    // The accepted 9 minutes are already in the official 4.
    expect(previewMinutes(official(), results, d('2027-01-20'))).toBe(12);
  });

  it('R29: a day the snapshot does not hold yet starts from 0', () => {
    expect(previewMinutes(official(), [r('2027-01-21', 3)], d('2027-01-21'))).toBe(3);
  });

  it('R29: with nothing unsent, the streak is the official one', () => {
    expect(streakOf(official(), [], d('2027-01-20'), history)).toMatchObject({
      current: 6,
      longest: 6,
      graceDays: 0,
    });
  });

  it("R29: an unsent lesson that meets today's goal grows the streak (and earns grace at 7)", () => {
    const s = streakOf(official(), [r('2027-01-20', 6)], d('2027-01-20'), history);
    expect([s.current, s.graceDays]).toEqual([7, 1]);
  });

  it('R29: a day already met officially is not counted twice', () => {
    const o = official({
      streak: { current: 7, longest: 7, graceDays: 1 },
      days: [
        { date: d('2027-01-20'), minutes: 10, goalMinutes: 10, goalMet: true, protected: false },
      ],
    });
    expect(streakOf(o, [r('2027-01-20', 5)], d('2027-01-20'), history).current).toBe(7);
  });

  it('R11, D60: an old snapshot and days missed since then end the streak in the preview', () => {
    // The phone is on the 22nd; the 20th and 21st were not met and there is no grace day.
    expect(streakOf(official(), [], d('2027-01-22'), history).current).toBe(0);
  });

  it("D1, D60: a new day's goal comes from the goal history", () => {
    const h = [...history, { from: d('2027-01-21'), minutes: 5 }];
    const o = official({
      days: [
        { date: d('2027-01-20'), minutes: 10, goalMinutes: 10, goalMet: true, protected: false },
      ],
      streak: { current: 7, longest: 7, graceDays: 1 },
    });
    expect(streakOf(o, [r('2027-01-21', 5)], d('2027-01-21'), h).current).toBe(8);
  });

  it('D60: an unsent result from before the snapshot day adds no streak day', () => {
    const s = streakOf(official(), [r('2027-01-18', 20)], d('2027-01-20'), history);
    expect(s.current).toBe(6);
  });

  it('D60: a phone clock behind the server shows the official streak', () => {
    expect(streakOf(official(), [r('2027-01-19', 20)], d('2027-01-19'), history).current).toBe(6);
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

  it('D60: synced results older than 60 days are pruned; unsent ones never', () => {
    const now = new Date('2027-03-22T10:00:00.000Z');
    expect(keepResult(r('2027-01-21', 4, 'accepted'), now)).toBe(true);
    expect(keepResult(r('2027-01-20', 4, 'accepted'), now)).toBe(false);
    expect(keepResult(r('2027-01-20', 4, 'progress_only'), now)).toBe(false);
    expect(keepResult(r('2026-01-01', 4, 'pending'), now)).toBe(true);
    expect(keepResult(r('2026-01-01', 4, 'local'), now)).toBe(true);
  });

  it('D40: with no goal history the default goal applies', () => {
    const o = official({ days: [], streak: { current: 0, longest: 0, graceDays: 0 } });
    const s = streakOf(o, [r('2027-01-20', DEFAULT_GOAL)], d('2027-01-20'), []);
    expect(s.current).toBe(1);
  });
});
