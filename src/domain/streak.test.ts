import * as fc from 'fast-check';

import { computeStreak, type DayRecord } from './streak.ts';
import { addDays, localDate as d, type LocalDate } from './time.ts';

const met = (...dates: string[]): DayRecord[] =>
  dates.map((date) => ({ date: d(date), goalMet: true }));
const opts = { graceDays: false } as const;
const today = d('2027-01-20');

describe('computeStreak', () => {
  it('R10: no days, no streak', () => {
    expect(computeStreak([], today, opts)).toEqual({
      current: 0,
      longest: 0,
      lastGoalDate: null,
      graceDays: 0,
      graceUsedOn: [],
    });
  });

  it('R10: consecutive met days ending today', () => {
    expect(computeStreak(met('2027-01-18', '2027-01-19', '2027-01-20'), today, opts)).toMatchObject(
      {
        current: 3,
        longest: 3,
        lastGoalDate: '2027-01-20',
      },
    );
  });

  it('R10: today never breaks the streak before it has ended', () => {
    const days = [...met('2027-01-18', '2027-01-19'), { date: d('2027-01-20'), goalMet: false }];
    expect(computeStreak(days, today, opts).current).toBe(2);
    expect(computeStreak(met('2027-01-18', '2027-01-19'), today, opts).current).toBe(2);
  });

  it('R10: a missed day sets the streak to 0', () => {
    expect(computeStreak(met('2027-01-17', '2027-01-18'), today, opts)).toMatchObject({
      current: 0,
      longest: 2,
    });
  });

  it('R10: a day with minutes but under the goal is a missed day', () => {
    const days = [
      ...met('2027-01-17'),
      { date: d('2027-01-18'), goalMet: false },
      ...met('2027-01-19', '2027-01-20'),
    ];
    expect(computeStreak(days, today, opts)).toMatchObject({ current: 2, longest: 2 });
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
    expect(computeStreak(days, today, opts)).toMatchObject({
      current: 2,
      longest: 4,
      lastGoalDate: '2027-01-20',
    });
  });

  it('R10: days after today (a wrong clock) are ignored; duplicates are fine', () => {
    const days = [...met('2027-01-20', '2027-01-21'), ...met('2027-01-20')];
    expect(computeStreak(days, today, opts)).toMatchObject({
      current: 1,
      longest: 1,
      lastGoalDate: '2027-01-20',
    });
  });

  it('R10: across the end of a year', () => {
    expect(
      computeStreak(met('2027-12-30', '2027-12-31', '2028-01-01'), d('2028-01-01'), opts).current,
    ).toBe(3);
  });

  const history = fc.array(
    fc.record({ offset: fc.integer({ min: 0, max: 60 }), goalMet: fc.boolean() }),
    { maxLength: 60 },
  );
  const toDays = (h: { offset: number; goalMet: boolean }[]): DayRecord[] =>
    h.map((x) => ({ date: addDays(d('2027-01-01'), x.offset), goalMet: x.goalMet }));
  const end: LocalDate = d('2027-03-01');

  it('R10: property: current ≤ longest', () => {
    fc.assert(
      fc.property(history, (h) => {
        const s = computeStreak(toDays(h), end, opts);
        expect(s.current).toBeLessThanOrEqual(s.longest);
      }),
    );
  });

  it('R10: property: marking one more day as met never lowers the streak', () => {
    fc.assert(
      fc.property(history, fc.integer({ min: 0, max: 59 }), (h, offset) => {
        const before = computeStreak(toDays(h), end, opts);
        const after = computeStreak(
          [...toDays(h), { date: addDays(d('2027-01-01'), offset), goalMet: true }],
          end,
          opts,
        );
        expect(after.current).toBeGreaterThanOrEqual(before.current);
        expect(after.longest).toBeGreaterThanOrEqual(before.longest);
      }),
    );
  });
});
