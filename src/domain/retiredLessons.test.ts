import { memberPoints, type ChallengeResult } from './challenge.ts';
import { dailyTotals, dayRecords } from './dailyGoal.ts';
import { doneLessonIds } from './preview.ts';
import {
  MIN_OLD_EXERCISES,
  REPLACED_LESSON_IDS,
  RETIRED_SUFFIX,
  isOldExerciseId,
  isOldResult,
  retireLessonIds,
  retireResult,
  retiredId,
} from './retiredLessons.ts';
import { judgeResult, type CatalogLesson, type ResultToJudge } from './serverChecks.ts';
import { computeStreak } from './streak.ts';
import { localDate } from './time.ts';
import type { SessionResult } from './types.ts';
import { lessonStates } from './unlock.ts';

/* D94: results of the 50 replaced lessons (25 IDs, each in hy and en) keep their minutes and streak days under a retired ID. */

let n = 0;
function result(over: Partial<SessionResult> = {}): SessionResult {
  n += 1;
  return {
    clientResultId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    kind: 'lesson',
    courseId: 'simple-bible',
    lessonId: 'sb-1-01',
    lang: 'en',
    startedAt: '2027-01-11T08:00:00.000Z',
    finishedAt: '2027-01-11T08:04:00.000Z',
    timeZone: 'Asia/Yerevan',
    localDate: localDate('2027-01-11'),
    estMinutes: 4,
    exerciseCount: 6,
    mistakes: 1,
    wrongExerciseIds: ['sb-1-01-e2'],
    isRepeat: false,
    sync: 'accepted',
    ...over,
  };
}

/** Old results of three days in a row, a Practice session, and one 7-exercise lesson. */
const before: SessionResult[] = [
  result({
    lessonId: 'sb-1-01',
    localDate: localDate('2027-01-09'),
    finishedAt: '2027-01-09T08:04:00.000Z',
  }),
  result({
    lessonId: 'sb-1-02',
    localDate: localDate('2027-01-10'),
    finishedAt: '2027-01-10T08:04:00.000Z',
  }),
  result({ lessonId: 'sb-1-03', exerciseCount: 7, estMinutes: 5 }),
  result({
    kind: 'practice',
    lessonId: null,
    exerciseCount: 8,
    estMinutes: 2,
    wrongExerciseIds: [],
  }),
  result({ courseId: 'deeper-bible', lessonId: 'db-2-05', wrongExerciseIds: ['db-2-05-e6'] }),
];
const after = before.map(retireResult);

/** The new Simple Bible level 1 and 2, in order. */
const newSimple = Array.from(
  { length: 10 },
  (_, i) => `sb-${Math.floor(i / 5) + 1}-0${(i % 5) + 1}`,
);

describe('retired lessons (D94)', () => {
  it('D94: the 25 replaced IDs (50 lessons in hy and en) are Simple Bible levels 1–3 and Deeper Bible levels 1–2', () => {
    expect(REPLACED_LESSON_IDS.size).toBe(25);
    for (const id of ['sb-1-01', 'sb-3-05', 'db-1-01', 'db-2-05']) {
      expect(REPLACED_LESSON_IDS.has(id)).toBe(true);
    }
    for (const id of ['sb-4-01', 'db-3-01', 'sb-1-06', 'tst-1-01']) {
      expect(REPLACED_LESSON_IDS.has(id)).toBe(false);
    }
  });

  it('D94: an old result gets the retired ID and no Practice entries; minutes and dates stay', () => {
    const [first] = after;
    expect(first).toEqual({ ...before[0], lessonId: 'sb-1-01.old', wrongExerciseIds: [] });
    expect(retiredId('db-2-05')).toBe(`db-2-05${RETIRED_SUFFIX}`);
  });

  it('D94: a new lesson (5 exercises), a Practice session and other lessons are left alone', () => {
    const fresh = result({ exerciseCount: 5, wrongExerciseIds: ['sb-1-01-e21'] });
    expect(isOldResult(fresh)).toBe(false);
    expect(retireResult(fresh)).toBe(fresh);
    const practice = before[3];
    if (!practice) throw new Error('fixture');
    expect(retireResult(practice)).toBe(practice);
    const later = result({ lessonId: 'sb-4-01', exerciseCount: MIN_OLD_EXERCISES });
    expect(retireResult(later)).toBe(later);
  });

  it('D94: running it again changes nothing, and never adds a second suffix', () => {
    expect(after.map(retireResult)).toEqual(after);
    expect(retireLessonIds(retireLessonIds(['sb-1-01', 'sb-4-01']))).toEqual([
      'sb-1-01.old',
      'sb-4-01',
    ]);
  });

  it('D94: the streak is the same before and after', () => {
    const today = localDate('2027-01-11');
    expect(computeStreak(dayRecords(after), today)).toEqual(
      computeStreak(dayRecords(before), today),
    );
    const streak = computeStreak(dayRecords(after), today);
    expect(streak.ok && streak.value.current).toBe(3);
  });

  it('D94: the minutes of each day are the same before and after', () => {
    expect([...dailyTotals(after)]).toEqual([...dailyTotals(before)]);
  });

  it('D94: challenge points are the same before and after', () => {
    const asChallenge = (rs: SessionResult[]): ChallengeResult[] =>
      rs.map((r) => ({
        kind: r.kind,
        status: 'accepted',
        isRepeat: r.isRepeat,
        finishedAt: r.finishedAt,
        itemCount: r.exerciseCount,
      }));
    const window = { startsAt: '2027-01-08T00:00:00.000Z', endsAt: '2027-01-15T00:00:00.000Z' };
    const member = { status: 'joined' as const, joinedAt: '2027-01-08T00:00:00.000Z' };
    const points = memberPoints(asChallenge(before), window, member);
    expect(points).toBe(5);
    expect(memberPoints(asChallenge(after), window, member)).toBe(points);
  });

  it('D94: on the phone the new sb-1-01 starts as not done, and old results unlock nothing', () => {
    const snapshot = {
      courses: [
        {
          courseId: 'simple-bible',
          completedLessonIds: retireLessonIds(['sb-1-01', 'sb-1-02', 'sb-1-03']),
        },
      ],
    };
    const done = doneLessonIds(snapshot, after, 'simple-bible');
    expect(done.sort()).toEqual(['sb-1-01.old', 'sb-1-02.old', 'sb-1-03.old']);
    const states = lessonStates(newSimple, done);
    expect(states[0]).toEqual({ id: 'sb-1-01', state: 'current' });
    expect(states.slice(1).every((s) => s.state === 'locked')).toBe(true);
  });

  it('D94: on the server a new sb-1-01 is a first completion, and sb-1-02 stays locked', () => {
    const catalog: CatalogLesson[] = newSimple.map((lessonId, i) => ({
      lessonId,
      courseId: 'simple-bible',
      level: Math.floor(i / 5) + 1,
      position: (i % 5) + 1,
      estMinutes: 3,
      exerciseCount: 5,
    }));
    const now = '2027-01-20T12:00:00.000Z';
    const ctx = {
      now,
      timeZone: 'Asia/Yerevan',
      catalog,
      completedLessonIds: new Set(retireLessonIds(['sb-1-01', 'sb-1-02', 'sb-1-03'])),
      // D96: the old mark the server may still hold for those lessons.
      marks: new Map([['simple-bible', 'sb-1-04']]),
      people: [],
      recentAccepted: [],
    };
    const send = (lessonId: string): ResultToJudge => ({
      clientResultId: lessonId,
      kind: 'lesson',
      courseId: 'simple-bible',
      lessonId,
      startedAt: '2027-01-20T11:50:00.000Z',
      finishedAt: '2027-01-20T11:55:00.000Z',
      exerciseCount: 5,
    });
    const first = judgeResult(send('sb-1-01'), ctx);
    expect(first.ok && first.value).toMatchObject({
      status: 'accepted',
      isRepeat: false,
      minutes: 3,
    });
    const second = judgeResult(send('sb-1-02'), ctx);
    expect(second.ok && second.value).toMatchObject({ status: 'rejected', flags: ['locked'] });
  });

  it('D94: Practice items of old exercises are recognised; new exercises (e21 and up) are not', () => {
    expect(isOldExerciseId('sb-1-01-e1')).toBe(true);
    expect(isOldExerciseId('db-2-05-e7')).toBe(true);
    expect(isOldExerciseId('sb-1-01-e21')).toBe(false);
    expect(isOldExerciseId('sb-4-01-e1')).toBe(false);
    expect(isOldExerciseId('sb-1-01')).toBe(false);
  });
});
