import { DEFAULT_GOAL } from './config.ts';
import {
  dailyActivity,
  dailyTotals,
  dayRecords,
  goalFor,
  goalMet,
  minutesByCourse,
  splitGoal,
  suggestCourse,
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

  it('R10, D71: day records mark each day with a finished lesson or Practice as studied', () => {
    const results = [r('2027-01-16', 5), r('2027-01-14', 1), r('2027-01-14', 4)];
    expect(dayRecords(results)).toEqual([
      { date: '2027-01-14', studied: true },
      { date: '2027-01-16', studied: true },
    ]);
  });

  it('D71: the daily goal plays no part: one short lesson under the goal is a streak day', () => {
    expect(dayRecords([r('2027-01-12', 3)])).toEqual([{ date: '2027-01-12', studied: true }]);
  });

  it("D71: results the server didn't accept add no streak day", () => {
    const results = [
      { ...r('2027-01-12', 4), sync: 'progress_only' as const },
      { ...r('2027-01-13', 4), sync: 'rejected' as const },
      { ...r('2027-01-14', 4), sync: 'local' as const },
    ];
    expect(dayRecords(results)).toEqual([{ date: '2027-01-14', studied: true }]);
  });

  it('R30, D71: a lesson saved without an account that was too fast adds no streak day', () => {
    const lesson = (date: string, seconds: number) => ({
      ...r(date, 4),
      sync: 'local' as const,
      kind: 'lesson' as const,
      exerciseCount: 6,
      startedAt: `${date}T10:00:00.000Z`,
      finishedAt: new Date(Date.parse(`${date}T10:00:00.000Z`) + seconds * 1000).toISOString(),
    });
    expect(dayRecords([lesson('2027-01-12', 29), lesson('2027-01-13', 30)])).toEqual([
      { date: '2027-01-13', studied: true },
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
      {
        date: '2027-01-11',
        minutes: 10,
        sessions: 2,
        studied: true,
        goalMinutes: 10,
        goalMet: true,
        protected: false,
      },
      {
        date: '2027-01-12',
        minutes: 4,
        sessions: 1,
        studied: true,
        goalMinutes: 5,
        goalMet: false,
        protected: false,
      },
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
      {
        date: '2027-01-12',
        minutes: 5,
        sessions: 1,
        studied: true,
        goalMinutes: 5,
        goalMet: true,
        protected: true,
      },
      {
        date: '2027-01-13',
        minutes: 0,
        sessions: 0,
        studied: false,
        goalMinutes: 5,
        goalMet: false,
        protected: true,
      },
    ]);
  });

  it('D71: an accepted session with 0 minutes still makes a streak day', () => {
    expect(dailyActivity([accepted('2027-01-12', 0)], goals, [])[0]).toMatchObject({
      sessions: 1,
      studied: true,
      goalMet: false,
    });
  });

  it('R10, D4: its records are valid streak input (no duplicate dates)', () => {
    const days = dailyActivity([accepted('2027-01-12', 5), accepted('2027-01-12', 5)], goals, [
      d('2027-01-12'),
      d('2027-01-12'),
    ]);
    expect(days).toHaveLength(1);
  });
});

describe('one goal across courses', () => {
  const course = (courseId: string, addedAt: string) => ({ courseId, addedAt });
  const sb = course('simple-bible', '2027-01-01T10:00:00.000Z');
  const db = course('deeper-bible', '2027-01-03T10:00:00.000Z');
  const ap = course('apologetics', '2027-01-02T10:00:00.000Z');

  it('R7, D14: the goal splits evenly; the remainder goes to the most recently added course', () => {
    expect(splitGoal(10, [sb, db])).toEqual(
      new Map([
        ['simple-bible', 5],
        ['deeper-bible', 5],
      ]),
    );
    // 10 / 3 = 3 each, remainder 1 to Deeper Bible (added last), whatever the list order.
    expect(splitGoal(10, [db, sb, ap])).toEqual(
      new Map([
        ['deeper-bible', 4],
        ['simple-bible', 3],
        ['apologetics', 3],
      ]),
    );
    expect(splitGoal(5, [sb, db, ap])).toEqual(
      new Map([
        ['simple-bible', 1],
        ['deeper-bible', 3],
        ['apologetics', 1],
      ]),
    );
    expect(splitGoal(15, [sb])).toEqual(new Map([['simple-bible', 15]]));
    expect(splitGoal(10, [])).toEqual(new Map());
  });

  it('R7: the split always adds up to the goal', () => {
    for (const goal of [5, 10, 15, 20]) {
      for (const courses of [[sb], [sb, db], [sb, db, ap]]) {
        const total = [...splitGoal(goal, courses).values()].reduce((a, b) => a + b, 0);
        expect(total).toBe(goal);
      }
    }
  });

  it('R9: the suggestion is the course with the least progress today', () => {
    const today = new Map([
      ['simple-bible', 8],
      ['deeper-bible', 4],
    ]);
    // Apologetics has nothing today.
    expect(suggestCourse([sb, db, ap], today)).toBe('apologetics');
    expect(suggestCourse([sb, db], today)).toBe('deeper-bible');
    expect(suggestCourse([], today)).toBeNull();
  });

  it('R9, D14: a tie goes to the most recently added course', () => {
    expect(suggestCourse([sb, db, ap], new Map())).toBe('deeper-bible');
    expect(
      suggestCourse(
        [sb, ap],
        new Map([
          ['apologetics', 4],
          ['simple-bible', 4],
        ]),
      ),
    ).toBe('apologetics');
  });

  it("R9: today's minutes per course count only today's results", () => {
    const res = (courseId: string, date: string, estMinutes: number) => ({
      courseId,
      localDate: d(date),
      estMinutes,
    });
    expect(
      minutesByCourse(
        [
          res('simple-bible', '2027-01-11', 4),
          res('simple-bible', '2027-01-11', 3),
          res('deeper-bible', '2027-01-10', 5),
          res('deeper-bible', '2027-01-11', 2),
        ],
        d('2027-01-11'),
      ),
    ).toEqual(
      new Map([
        ['simple-bible', 7],
        ['deeper-bible', 2],
      ]),
    );
  });
});
