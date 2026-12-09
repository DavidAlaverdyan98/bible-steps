import { DEFAULT_GOAL } from './config.ts';
import {
  dailyActivity,
  dailyTotals,
  dayRecords,
  goalFor,
  goalMet,
  type GoalChange,
} from './dailyGoal.ts';
import { localDate as d } from './time.ts';

const r = (date: string, estMinutes: number, isRepeat = false) => ({
  localDate: d(date),
  estMinutes,
  isRepeat,
});

describe('daily goal', () => {
  it('R8: a finished lesson adds its estimated minutes to its day', () => {
    const totals = dailyTotals([r('2027-01-11', 4), r('2027-01-11', 3), r('2027-01-12', 5)]);
    expect(totals.get(d('2027-01-11'))).toBe(7);
    expect(totals.get(d('2027-01-12'))).toBe(5);
    expect(totals.get(d('2027-01-13'))).toBeUndefined();
  });

  it('D9: a repeated lesson counts too', () => {
    expect(dailyTotals([r('2027-01-11', 4), r('2027-01-11', 4, true)]).get(d('2027-01-11'))).toBe(
      8,
    );
  });

  it('R10: the goal is met when the total reaches it', () => {
    expect(goalMet(9, 10)).toBe(false);
    expect(goalMet(10, 10)).toBe(true);
    expect(goalMet(12, 10)).toBe(true);
  });

  const history: GoalChange[] = [
    { from: d('2027-01-10'), minutes: 10 },
    { from: d('2027-01-15'), minutes: 5 },
    { from: d('2027-01-15'), minutes: 20 }, // changed twice that day: the last one wins
  ];

  it('D1: a goal applies from the day it was chosen', () => {
    expect(goalFor(history, d('2027-01-10'))).toBe(10);
    expect(goalFor(history, d('2027-01-14'))).toBe(10);
    expect(goalFor(history, d('2027-01-15'))).toBe(20);
    expect(goalFor(history, d('2027-03-01'))).toBe(20);
  });

  it('D40: before the first choice, the earliest goal applies; with no history, the default', () => {
    expect(goalFor(history, d('2027-01-01'))).toBe(10);
    expect(
      goalFor(
        [
          { from: d('2027-02-01'), minutes: 15 },
          { from: d('2027-01-20'), minutes: 5 },
        ],
        d('2027-01-01'),
      ),
    ).toBe(5);
    expect(goalFor([], d('2027-01-01'))).toBe(DEFAULT_GOAL);
  });

  it('R10: day records say, for each day with minutes, whether its own goal was met', () => {
    const results = [
      r('2027-01-14', 4),
      r('2027-01-14', 4),
      r('2027-01-15', 4),
      r('2027-01-16', 5),
      r('2027-01-16', 5),
    ];
    expect(dayRecords(results, history)).toEqual([
      { date: '2027-01-14', goalMet: false }, // 8 of 10
      { date: '2027-01-15', goalMet: false }, // 4 of 20
      { date: '2027-01-16', goalMet: false }, // 10 of 20
    ]);
    expect(dayRecords([r('2027-01-12', 5), r('2027-01-12', 5)], history)).toEqual([
      { date: '2027-01-12', goalMet: true },
    ]);
  });
});

describe('dailyActivity (the server, Step 2)', () => {
  const accepted = (date: string, minutes: number) => ({ localDate: d(date), minutes });
  const goals: GoalChange[] = [
    { from: d('2027-01-01'), minutes: 10 },
    { from: d('2027-01-12'), minutes: 5 },
  ];

  it('R29, D7: one record per day from the server minutes, oldest first', () => {
    expect(
      dailyActivity(
        [accepted('2027-01-12', 4), accepted('2027-01-11', 6), accepted('2027-01-11', 4)],
        goals,
        [],
      ),
    ).toEqual([
      { date: '2027-01-11', minutes: 10, goalMinutes: 10, goalMet: true, protected: false },
      { date: '2027-01-12', minutes: 4, goalMinutes: 5, goalMet: false, protected: false },
    ]);
  });

  it('D1: each day keeps the goal that applied on it', () => {
    const days = dailyActivity([accepted('2027-01-11', 5), accepted('2027-01-12', 5)], goals, []);
    expect(days.map((x) => [x.goalMinutes, x.goalMet])).toEqual([
      [10, false],
      [5, true],
    ]);
  });

  it('D49: a result counts on its stored date, whatever the time zone is now', () => {
    // No time zone is involved: the date was fixed when the result was judged (D12).
    expect(dailyActivity([accepted('2027-01-11', 10)], goals, [])[0]?.date).toBe('2027-01-11');
  });

  it('D3: a protected date gets a record even with no minutes, so the replay sees it', () => {
    expect(
      dailyActivity([accepted('2027-01-12', 5)], goals, [d('2027-01-13'), d('2027-01-12')]),
    ).toEqual([
      { date: '2027-01-12', minutes: 5, goalMinutes: 5, goalMet: true, protected: true },
      { date: '2027-01-13', minutes: 0, goalMinutes: 5, goalMet: false, protected: true },
    ]);
  });

  it('R10, D4: its records are valid streak input (no duplicate dates)', () => {
    const days = dailyActivity([accepted('2027-01-12', 5), accepted('2027-01-12', 5)], goals, [
      d('2027-01-12'),
      d('2027-01-12'),
    ]);
    expect(days).toHaveLength(1);
  });
});
