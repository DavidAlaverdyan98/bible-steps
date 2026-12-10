import * as fc from 'fast-check';

import { computeStreak, graceDayShowing, type DayRecord, type StreakState } from './streak.ts';
import { addDays, localDate as d, type LocalDate } from './time.ts';

const met = (...dates: string[]): DayRecord[] =>
  dates.map((date) => ({ date: d(date), goalMet: true }));
const missed = (date: string): DayRecord => ({ date: d(date), goalMet: false });
const protectedDay = (date: string): DayRecord => ({
  date: d(date),
  goalMet: false,
  protected: true,
});
/** `count` met days in a row, starting on `from`. */
const run = (from: string, count: number): DayRecord[] =>
  Array.from({ length: count }, (_, i) => ({ date: addDays(d(from), i), goalMet: true }));

const opts = { graceDays: false } as const;
const grace = { graceDays: true } as const;
const today = d('2027-01-20');

function streak(
  days: readonly DayRecord[],
  on: LocalDate,
  options: Parameters<typeof computeStreak>[2],
): StreakState {
  const r = computeStreak(days, on, options);
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
}

// Random histories: at most one record per day, offsets 0–60 from Jan 1.
const history = fc.uniqueArray(
  fc.record({
    offset: fc.integer({ min: 0, max: 60 }),
    goalMet: fc.boolean(),
    protected: fc.boolean(),
  }),
  { maxLength: 61, selector: (x) => x.offset },
);
type Entry = { offset: number; goalMet: boolean; protected: boolean };
const toDays = (h: readonly Entry[]): DayRecord[] =>
  h.map((x) => ({
    date: addDays(d('2027-01-01'), x.offset),
    goalMet: x.goalMet,
    protected: x.protected,
  }));
const end: LocalDate = d('2027-03-01');

describe('computeStreak without grace days (Step 1, the phone before sign-in)', () => {
  it('R10: no days, no streak', () => {
    expect(streak([], today, opts)).toEqual({
      current: 0,
      longest: 0,
      lastGoalDate: null,
      graceDays: 0,
      graceUsedOn: [],
    });
  });

  it('R10: consecutive met days ending today', () => {
    expect(streak(met('2027-01-18', '2027-01-19', '2027-01-20'), today, opts)).toMatchObject({
      current: 3,
      longest: 3,
      lastGoalDate: '2027-01-20',
    });
  });

  it('R10: today never breaks the streak before it has ended', () => {
    const days = [...met('2027-01-18', '2027-01-19'), missed('2027-01-20')];
    expect(streak(days, today, opts).current).toBe(2);
    expect(streak(met('2027-01-18', '2027-01-19'), today, opts).current).toBe(2);
  });

  it('R10: a missed day sets the streak to 0', () => {
    expect(streak(met('2027-01-17', '2027-01-18'), today, opts)).toMatchObject({
      current: 0,
      longest: 2,
    });
  });

  it('R10: a day with minutes but under the goal is a missed day', () => {
    const days = [...met('2027-01-17'), missed('2027-01-18'), ...met('2027-01-19', '2027-01-20')];
    expect(streak(days, today, opts)).toMatchObject({ current: 2, longest: 2 });
  });

  it('R10: longest remembers an earlier, longer run', () => {
    const days = met(
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
      '2027-01-19',
      '2027-01-20',
    );
    expect(streak(days, today, opts)).toMatchObject({
      current: 2,
      longest: 4,
      lastGoalDate: '2027-01-20',
    });
  });

  it('R10: days after today (a wrong clock) are ignored', () => {
    expect(streak(met('2027-01-20', '2027-01-21'), today, opts)).toMatchObject({
      current: 1,
      longest: 1,
      lastGoalDate: '2027-01-20',
    });
  });

  it('R10: across the end of a year', () => {
    const s = streak(met('2027-12-30', '2027-12-31', '2028-01-01'), d('2028-01-01'), opts);
    expect(s.current).toBe(3);
  });

  it('R10: without grace days, grace and protected dates are ignored', () => {
    const days = [...run('2027-01-05', 14), protectedDay('2027-01-19'), ...met('2027-01-20')];
    expect(streak(days, today, opts)).toMatchObject({ current: 1, graceDays: 0, graceUsedOn: [] });
  });

  it('R10: property: current ≤ longest', () => {
    fc.assert(
      fc.property(history, (h) => {
        const s = streak(toDays(h), end, opts);
        expect(s.current).toBeLessThanOrEqual(s.longest);
      }),
    );
  });

  it('R10: property: marking one more day as met never lowers the streak', () => {
    fc.assert(
      fc.property(history, fc.integer({ min: 0, max: 59 }), (h, offset) => {
        const before = streak(toDays(h), end, opts);
        const others = h.filter((x) => x.offset !== offset);
        const after = streak(
          toDays([...others, { offset, goalMet: true, protected: false }]),
          end,
          opts,
        );
        expect(after.current).toBeGreaterThanOrEqual(before.current);
        expect(after.longest).toBeGreaterThanOrEqual(before.longest);
      }),
    );
  });
});

describe('computeStreak with grace days (the server, Step 2)', () => {
  it('D4: the first day ever', () => {
    expect(streak(met('2027-01-20'), today, grace)).toEqual({
      current: 1,
      longest: 1,
      lastGoalDate: '2027-01-20',
      graceDays: 0,
      graceUsedOn: [],
    });
  });

  it('R10: goal met today extends the streak', () => {
    expect(streak(run('2027-01-17', 4), today, grace)).toMatchObject({ current: 4, longest: 4 });
  });

  it('D5: today is never a missed day before it has ended', () => {
    const days = [...run('2027-01-16', 4), missed('2027-01-20')];
    expect(streak(days, today, grace)).toMatchObject({ current: 4, graceUsedOn: [] });
  });

  it('R11: yesterday missed with 0 grace days: the streak goes back to 0', () => {
    expect(streak(run('2027-01-14', 5), today, grace)).toMatchObject({
      current: 0,
      longest: 5,
      graceDays: 0,
      graceUsedOn: [],
    });
  });

  it('R11, D5: yesterday missed with 1 grace day: it is used and the streak is kept, not increased', () => {
    // Jan 12–18 is 7 days: one grace day earned. Jan 19 missed.
    expect(streak(run('2027-01-12', 7), today, grace)).toEqual({
      current: 7,
      longest: 7,
      lastGoalDate: '2027-01-18',
      graceDays: 0,
      graceUsedOn: ['2027-01-19'],
    });
  });

  it('R11, D5: yesterday missed with 2 grace days: one is used, one is left', () => {
    // Jan 5–18 is 14 days: two grace days earned.
    expect(streak(run('2027-01-05', 14), today, grace)).toMatchObject({
      current: 14,
      graceDays: 1,
      graceUsedOn: ['2027-01-19'],
    });
  });

  it('R11, D5: three missed days with 2 grace days: two are covered, the third ends the streak', () => {
    // Jan 3–16 is 14 days; Jan 17, 18 and 19 are missed.
    expect(streak(run('2027-01-03', 14), today, grace)).toEqual({
      current: 0,
      longest: 14,
      lastGoalDate: '2027-01-16',
      graceDays: 0,
      graceUsedOn: ['2027-01-17', '2027-01-18'],
    });
  });

  it('R12, D6: a grace day is earned at 7 and another at 14, not before', () => {
    expect(streak(run('2027-01-15', 6), today, grace).graceDays).toBe(0);
    expect(streak(run('2027-01-14', 7), today, grace).graceDays).toBe(1);
    expect(streak(run('2027-01-08', 13), today, grace).graceDays).toBe(1);
    expect(streak(run('2027-01-07', 14), today, grace).graceDays).toBe(2);
  });

  it('R12, D6: nobody holds more than 2 grace days', () => {
    expect(streak(run('2026-12-31', 21), today, grace)).toMatchObject({
      current: 21,
      graceDays: 2,
    });
  });

  it('D6: a day covered by a grace day does not count toward the next multiple of 7', () => {
    // 7 met (grace 1) → Jan 8 covered (grace 0) → 6 met = streak 13, still no grace day.
    const days = [...run('2027-01-01', 7), ...run('2027-01-09', 6)];
    expect(streak(days, d('2027-01-14'), grace)).toMatchObject({ current: 13, graceDays: 0 });
    // The 14th met day earns it.
    const more = [...days, ...met('2027-01-15')];
    expect(streak(more, d('2027-01-15'), grace)).toMatchObject({ current: 14, graceDays: 1 });
  });

  it('R13, D3: a protected date is neither a miss nor a grace-day use', () => {
    const days = [...run('2027-01-16', 3), protectedDay('2027-01-19'), ...met('2027-01-20')];
    expect(streak(days, today, grace)).toMatchObject({ current: 4, graceDays: 0, graceUsedOn: [] });
    // With a grace day in hand, it stays in hand.
    const withGrace = [...run('2027-01-12', 7), protectedDay('2027-01-19'), ...met('2027-01-20')];
    expect(streak(withGrace, today, grace)).toMatchObject({ current: 8, graceDays: 1 });
  });

  it('D3, D50: a second protected date within 7 days is an ordinary missed day', () => {
    const days = [
      ...run('2027-01-11', 2),
      protectedDay('2027-01-13'),
      ...run('2027-01-14', 4),
      protectedDay('2027-01-18'),
      ...met('2027-01-19', '2027-01-20'),
    ];
    // Jan 13 is protected; Jan 18 is only 5 days later, so it is a miss with no grace day left.
    expect(streak(days, today, grace)).toMatchObject({ current: 2, longest: 6, graceUsedOn: [] });
  });

  it('D50: a protected date with no streak to protect does not use up the 7-day window', () => {
    const days = [
      ...run('2027-01-05', 2),
      missed('2027-01-07'), // the streak goes back to 0
      protectedDay('2027-01-08'), // nothing to protect
      ...run('2027-01-09', 5),
      protectedDay('2027-01-14'), // only 6 days later, but the first one never applied
      ...run('2027-01-15', 6),
    ];
    expect(streak(days, today, grace)).toMatchObject({ current: 11, graceUsedOn: [] });
  });

  it('D3, D50: protected dates 7 days apart both apply', () => {
    const days = [
      ...run('2027-01-04', 2),
      protectedDay('2027-01-06'),
      ...run('2027-01-07', 6),
      protectedDay('2027-01-13'),
      ...run('2027-01-14', 7),
    ];
    expect(streak(days, today, grace)).toMatchObject({ current: 15, graceUsedOn: [] });
  });

  it('D4: records out of order give the same streak', () => {
    const days = [...run('2027-01-05', 14), missed('2027-01-19'), ...met('2027-01-20')];
    const shuffled = [...days.slice(7), ...days.slice(0, 7)].reverse();
    expect(streak(shuffled, today, grace)).toEqual(streak(days, today, grace));
  });

  it('D4: a duplicate date is a typed error', () => {
    const days = [...met('2027-01-18', '2027-01-19'), missed('2027-01-19')];
    expect(computeStreak(days, today, grace)).toEqual({
      ok: false,
      error: { kind: 'duplicate_date', date: '2027-01-19' },
    });
    expect(computeStreak(days, today, opts).ok).toBe(false);
  });

  it('R12: property: 0 ≤ grace days ≤ 2', () => {
    fc.assert(
      fc.property(history, (h) => {
        const s = streak(toDays(h), end, grace);
        expect(s.graceDays).toBeGreaterThanOrEqual(0);
        expect(s.graceDays).toBeLessThanOrEqual(2);
      }),
    );
  });

  it('D4: property: current ≤ longest', () => {
    fc.assert(
      fc.property(history, (h) => {
        const s = streak(toDays(h), end, grace);
        expect(s.current).toBeLessThanOrEqual(s.longest);
      }),
    );
  });

  it('R11: property: grace days are used only on days whose goal was not met', () => {
    fc.assert(
      fc.property(history, (h) => {
        const days = toDays(h);
        const metDates = new Set(days.filter((x) => x.goalMet).map((x) => x.date));
        for (const used of streak(days, end, grace).graceUsedOn) {
          expect(metDates.has(used)).toBe(false);
        }
      }),
    );
  });

  it('D4: replaying 2,000 days takes under 5 ms', async () => {
    const start = d('2021-07-01');
    const days: DayRecord[] = Array.from({ length: 2000 }, (_, i) => ({
      date: addDays(start, i),
      goalMet: i % 9 !== 4,
      protected: i % 40 === 13,
    }));
    const on = addDays(start, 1999);
    for (let i = 0; i < 10; i++) streak(days, on, grace); // warm up
    // The test clock may count whole milliseconds and other test files share the CPU, so this
    // takes the best of 20 batches, each the average of 10 replays, with a short pause between
    // batches so they sample different moments of a busy machine. The limit itself stays 5 ms.
    const times: number[] = [];
    for (let b = 0; b < 20; b++) {
      const t0 = performance.now();
      for (let i = 0; i < 10; i++) streak(days, on, grace);
      times.push((performance.now() - t0) / 10);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(Math.min(...times)).toBeLessThan(5);
  });

  describe('carrying on from a known state (D60)', () => {
    it('D60: a met day after the start grows the carried streak and earns grace at 7', () => {
      const s = streak(met('2027-01-20'), today, {
        ...grace,
        start: { after: d('2027-01-19'), current: 6, longest: 9, graceDays: 0 },
      });
      expect([s.current, s.longest, s.graceDays]).toEqual([7, 9, 1]);
    });

    it('D60: days missed since the start use a grace day, then end the streak', () => {
      const start = { after: d('2027-01-17'), current: 5, longest: 5, graceDays: 1 };
      // The 18th is covered by the grace day; the 19th has none left.
      expect(streak([], today, { ...grace, start })).toMatchObject({ current: 0, longest: 5 });
      expect(streak([], d('2027-01-19'), { ...grace, start })).toMatchObject({
        current: 5,
        graceDays: 0,
      });
    });

    it('D60: records on or before the start are ignored', () => {
      const start = { after: d('2027-01-19'), current: 3, longest: 3, graceDays: 0 };
      const s = streak([...met('2027-01-19'), missed('2027-01-18')], today, { ...grace, start });
      expect(s.current).toBe(3);
    });

    it('D60: property: replaying in two parts gives the same streak as one replay', () => {
      fc.assert(
        fc.property(
          fc.uniqueArray(fc.integer({ min: 0, max: 60 }), { maxLength: 40 }),
          fc.integer({ min: 0, max: 59 }),
          fc.array(fc.boolean(), { minLength: 61, maxLength: 61 }),
          (offsets, split, metOn) => {
            const base = d('2026-11-20');
            const days = offsets.map((o) => ({
              date: addDays(base, o),
              goalMet: metOn[o] ?? true,
            }));
            const end = addDays(base, 60);
            const at = addDays(base, split);
            const first = streak(
              days.filter((x) => x.date <= at),
              addDays(at, 1),
              grace,
            );
            const whole = streak(days, end, grace);
            const parts = streak(
              days.filter((x) => x.date > at),
              end,
              { ...grace, start: { after: at, ...first } },
            );
            expect([parts.current, parts.longest, parts.graceDays]).toEqual([
              whole.current,
              whole.longest,
              whole.graceDays,
            ]);
          },
        ),
      );
    });
  });
});

describe('graceDayShowing (the dimmer flame)', () => {
  const state = (s: Partial<StreakState>): StreakState => ({
    current: 4,
    longest: 4,
    lastGoalDate: d('2027-01-18'),
    graceDays: 1,
    graceUsedOn: [],
    ...s,
  });

  it('R11, D36: a grace day covered a missed day and no goal was met since: dimmer', () => {
    expect(graceDayShowing(state({ graceUsedOn: [d('2027-01-19')] }))).toBe(true);
  });

  it('R11, D36: a goal met after the covered day: full brightness again', () => {
    const s = state({ graceUsedOn: [d('2027-01-17')], lastGoalDate: d('2027-01-18') });
    expect(graceDayShowing(s)).toBe(false);
  });

  it('R11, D36: no grace day used, or no streak left: not dimmer', () => {
    expect(graceDayShowing(state({}))).toBe(false);
    expect(graceDayShowing(state({ current: 0, graceUsedOn: [d('2027-01-19')] }))).toBe(false);
  });

  it('R11, D36: from the real computation: yesterday missed and covered', () => {
    const s = streak(run('2027-01-12', 7), today, grace);
    expect(s.graceUsedOn).toHaveLength(1);
    expect(graceDayShowing(s)).toBe(true);
  });
});
