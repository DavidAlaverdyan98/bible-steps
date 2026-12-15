import * as fc from 'fast-check';

import { computeStreak, type DayRecord, type StreakState } from './streak.ts';
import { addDays, dayNumber, localDate as d, type LocalDate } from './time.ts';

const studied = (...dates: string[]): DayRecord[] =>
  dates.map((date) => ({ date: d(date), studied: true }));
const missed = (date: string): DayRecord => ({ date: d(date), studied: false });
const protectedDay = (date: string): DayRecord => ({
  date: d(date),
  studied: false,
  protected: true,
});
/** `count` studied days in a row, starting on `from`. */
const run = (from: string, count: number): DayRecord[] =>
  Array.from({ length: count }, (_, i) => ({ date: addDays(d(from), i), studied: true }));

const today = d('2027-01-20');

function streak(
  days: readonly DayRecord[],
  on: LocalDate,
  options?: Parameters<typeof computeStreak>[2],
): StreakState {
  const r = computeStreak(days, on, options);
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
}

// Random histories: at most one record per day, offsets 0–60 from Jan 1.
const history = fc.uniqueArray(
  fc.record({
    offset: fc.integer({ min: 0, max: 60 }),
    studied: fc.boolean(),
    protected: fc.boolean(),
  }),
  { maxLength: 61, selector: (x) => x.offset },
);
type Entry = { offset: number; studied: boolean; protected: boolean };
const toDays = (h: readonly Entry[]): DayRecord[] =>
  h.map((x) => ({
    date: addDays(d('2027-01-01'), x.offset),
    studied: x.studied,
    protected: x.protected,
  }));
const end: LocalDate = d('2027-03-01');

describe('computeStreak (D71: one finished lesson or Practice a day)', () => {
  it('R10: no days, no streak', () => {
    expect(streak([], today)).toEqual({ current: 0, longest: 0, lastStreakDate: null });
  });

  it('R10: the first day ever', () => {
    expect(streak(studied('2027-01-20'), today)).toEqual({
      current: 1,
      longest: 1,
      lastStreakDate: '2027-01-20',
    });
  });

  it('R10: each studied day in a row adds 1', () => {
    expect(streak(studied('2027-01-18', '2027-01-19', '2027-01-20'), today)).toMatchObject({
      current: 3,
      longest: 3,
      lastStreakDate: '2027-01-20',
    });
  });

  it('D71: today never breaks the streak before it has ended', () => {
    const days = [...studied('2027-01-18', '2027-01-19'), missed('2027-01-20')];
    expect(streak(days, today).current).toBe(2);
    expect(streak(studied('2027-01-18', '2027-01-19'), today).current).toBe(2);
  });

  it('R11: one day with no finished lesson sets the streak to 0', () => {
    expect(streak(studied('2027-01-17', '2027-01-18'), today)).toMatchObject({
      current: 0,
      longest: 2,
      lastStreakDate: '2027-01-18',
    });
  });

  it('R11: a recorded day with nothing finished is a missed day', () => {
    const days = [
      ...studied('2027-01-17'),
      missed('2027-01-18'),
      ...studied('2027-01-19', '2027-01-20'),
    ];
    expect(streak(days, today)).toMatchObject({ current: 2, longest: 2 });
  });

  it('R11, D71: a long streak has no grace days: one missed day still ends it', () => {
    // Jan 5–18 is 14 days; Jan 19 is missed.
    expect(streak(run('2027-01-05', 14), today)).toEqual({
      current: 0,
      longest: 14,
      lastStreakDate: '2027-01-18',
    });
  });

  it('R10: longest remembers an earlier, longer run', () => {
    const days = studied(
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
      '2027-01-19',
      '2027-01-20',
    );
    expect(streak(days, today)).toMatchObject({
      current: 2,
      longest: 4,
      lastStreakDate: '2027-01-20',
    });
  });

  it('R10: days after today (a wrong clock) are ignored', () => {
    expect(streak(studied('2027-01-20', '2027-01-21'), today)).toMatchObject({
      current: 1,
      longest: 1,
      lastStreakDate: '2027-01-20',
    });
  });

  it('R10: across the end of a year', () => {
    const s = streak(studied('2027-12-30', '2027-12-31', '2028-01-01'), d('2028-01-01'));
    expect(s.current).toBe(3);
  });

  it('R13, D3: a protected date is not a miss, and adds no day', () => {
    const days = [...run('2027-01-16', 3), protectedDay('2027-01-19'), ...studied('2027-01-20')];
    expect(streak(days, today)).toMatchObject({ current: 4, longest: 4 });
  });

  it('D3, D50: a second protected date within 7 days is an ordinary missed day', () => {
    const days = [
      ...run('2027-01-11', 2),
      protectedDay('2027-01-13'),
      ...run('2027-01-14', 4),
      protectedDay('2027-01-18'),
      ...studied('2027-01-19', '2027-01-20'),
    ];
    // Jan 13 is protected; Jan 18 is only 5 days later, so it ends the streak.
    expect(streak(days, today)).toMatchObject({ current: 2, longest: 6 });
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
    expect(streak(days, today)).toMatchObject({ current: 11 });
  });

  it('D3, D50: protected dates 7 days apart both apply', () => {
    const days = [
      ...run('2027-01-04', 2),
      protectedDay('2027-01-06'),
      ...run('2027-01-07', 6),
      protectedDay('2027-01-13'),
      ...run('2027-01-14', 7),
    ];
    expect(streak(days, today)).toMatchObject({ current: 15 });
  });

  it('D4: records out of order give the same streak', () => {
    const days = [...run('2027-01-05', 14), missed('2027-01-19'), ...studied('2027-01-20')];
    const shuffled = [...days.slice(7), ...days.slice(0, 7)].reverse();
    expect(streak(shuffled, today)).toEqual(streak(days, today));
  });

  it('D4: a duplicate date is a typed error', () => {
    const days = [...studied('2027-01-18', '2027-01-19'), missed('2027-01-19')];
    expect(computeStreak(days, today)).toEqual({
      ok: false,
      error: { kind: 'duplicate_date', date: '2027-01-19' },
    });
  });

  it('R10: property: current ≤ longest', () => {
    fc.assert(
      fc.property(history, (h) => {
        const s = streak(toDays(h), end);
        expect(s.current).toBeLessThanOrEqual(s.longest);
      }),
    );
  });

  it('R10, R11: property: without protected dates, current is the run of studied days ending today or yesterday', () => {
    fc.assert(
      fc.property(history, (h) => {
        const days = toDays(h.map((x) => ({ ...x, protected: false })));
        const done = new Set(days.filter((x) => x.studied).map((x) => x.date));
        // Today may still be open: count back from today if studied, else from yesterday.
        let n = done.has(end) ? 0 : 1;
        let expected = 0;
        while (done.has(addDays(end, -n))) {
          expected += 1;
          n += 1;
        }
        expect(streak(days, end).current).toBe(expected);
      }),
    );
  });

  it('R10: property: one more studied day never lowers the streak', () => {
    fc.assert(
      fc.property(history, fc.integer({ min: 0, max: 59 }), (h, offset) => {
        const before = streak(toDays(h), end);
        const others = h.filter((x) => x.offset !== offset);
        const after = streak(toDays([...others, { offset, studied: true, protected: false }]), end);
        expect(after.current).toBeGreaterThanOrEqual(before.current);
        expect(after.longest).toBeGreaterThanOrEqual(before.longest);
      }),
    );
  });

  it('D4: replaying 2,000 days takes under 5 ms', async () => {
    const start = d('2021-07-01');
    const days: DayRecord[] = Array.from({ length: 2000 }, (_, i) => ({
      date: addDays(start, i),
      studied: i % 9 !== 4,
      protected: i % 40 === 13,
    }));
    const on = addDays(start, 1999);
    for (let i = 0; i < 10; i++) streak(days, on); // warm up
    // The test clock may count whole milliseconds and other test files share the CPU, so this
    // takes the best of 20 batches, each the average of 10 replays, with a short pause between
    // batches so they sample different moments of a busy machine. The limit itself stays 5 ms.
    const times: number[] = [];
    for (let b = 0; b < 20; b++) {
      const t0 = performance.now();
      for (let i = 0; i < 10; i++) streak(days, on);
      times.push((performance.now() - t0) / 10);
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(Math.min(...times)).toBeLessThan(5);
  });

  describe('carrying on from a known state (D60)', () => {
    it('D60: a studied day after the start grows the carried streak', () => {
      const s = streak(studied('2027-01-20'), today, {
        start: { after: d('2027-01-19'), current: 6, longest: 9 },
      });
      expect([s.current, s.longest]).toEqual([7, 9]);
    });

    it('D60: a day missed since the start ends the streak', () => {
      const start = { after: d('2027-01-18'), current: 5, longest: 5 };
      // Jan 19 is still today: kept. From Jan 20, Jan 19 is missed.
      expect(streak([], d('2027-01-19'), { start })).toMatchObject({ current: 5 });
      expect(streak([], today, { start })).toMatchObject({ current: 0, longest: 5 });
    });

    it('D60: records on or before the start are ignored', () => {
      const start = { after: d('2027-01-19'), current: 3, longest: 3 };
      const s = streak([...studied('2027-01-19'), missed('2027-01-18')], today, { start });
      expect(s.current).toBe(3);
    });

    it('D60: property: replaying in two parts gives the same streak as one replay', () => {
      fc.assert(
        fc.property(
          fc.uniqueArray(fc.integer({ min: 0, max: 60 }), { maxLength: 40 }),
          fc.integer({ min: 0, max: 59 }),
          fc.array(fc.boolean(), { minLength: 61, maxLength: 61 }),
          (offsets, split, studiedOn) => {
            const base = d('2026-11-20');
            const days = offsets.map((o) => ({
              date: addDays(base, o),
              studied: studiedOn[o] ?? true,
            }));
            const last = addDays(base, 60);
            const at = addDays(base, split);
            const first = streak(
              days.filter((x) => dayNumber(x.date) <= dayNumber(at)),
              addDays(at, 1),
            );
            const whole = streak(days, last);
            const parts = streak(
              days.filter((x) => dayNumber(x.date) > dayNumber(at)),
              last,
              { start: { after: at, current: first.current, longest: first.longest } },
            );
            expect([parts.current, parts.longest]).toEqual([whole.current, whole.longest]);
          },
        ),
      );
    });
  });
});
