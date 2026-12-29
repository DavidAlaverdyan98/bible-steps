import {
  LATE_WINDOW_HOURS,
  LESSON_SECONDS_PER_EXERCISE,
  MAX_LESSONS_PER_HOUR,
  PRACTICE_MAX_ITEMS,
} from './config.ts';
import {
  flagsForReview,
  readableTime,
  judgeBatch,
  judgeResult,
  type CatalogLesson,
  type JudgeContext,
  type ResultToJudge,
  type Verdict,
} from './serverChecks.ts';

const NOW = '2027-01-20T12:00:00.000Z';
const at = (minutesBeforeNow: number) =>
  new Date(Date.parse(NOW) - minutesBeforeNow * 60_000).toISOString();

/** simple-bible: level 1 has 12 lessons (sb-1-01 … sb-1-12), level 2 has one (sb-2-01). */
const catalog: CatalogLesson[] = [
  ...Array.from({ length: 12 }, (_, i) => ({
    lessonId: `sb-1-${String(i + 1).padStart(2, '0')}`,
    courseId: 'simple-bible',
    level: 1,
    position: i + 1,
    estMinutes: 4,
    exerciseCount: 6,
  })),
  {
    lessonId: 'sb-2-01',
    courseId: 'simple-bible',
    level: 2,
    position: 1,
    estMinutes: 5,
    exerciseCount: 8,
  },
];

/** A lesson finished `minutesAgo` before NOW, after `seconds` of work. */
function lesson(lessonId: string, minutesAgo = 10, seconds = 300, id = lessonId): ResultToJudge {
  const finishedAt = at(minutesAgo);
  return {
    clientResultId: id,
    kind: 'lesson',
    courseId: 'simple-bible',
    lessonId,
    startedAt: new Date(Date.parse(finishedAt) - seconds * 1000).toISOString(),
    finishedAt,
    exerciseCount: 6,
  };
}

function practice(items: number, minutesAgo = 10, seconds = 300, id = 'p1'): ResultToJudge {
  const finishedAt = at(minutesAgo);
  return {
    clientResultId: id,
    kind: 'practice',
    courseId: 'simple-bible',
    lessonId: null,
    startedAt: new Date(Date.parse(finishedAt) - seconds * 1000).toISOString(),
    finishedAt,
    exerciseCount: items,
  };
}

const ctx = (over: Partial<JudgeContext> = {}): JudgeContext => ({
  now: NOW,
  timeZone: 'Asia/Yerevan',
  catalog,
  completedLessonIds: new Set<string>(),
  marks: new Map(),
  people: [],
  recentAccepted: [],
  ...over,
});

function judge(result: ResultToJudge, context: JudgeContext = ctx()): Verdict {
  const r = judgeResult(result, context);
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
}

const accepted = (kind: 'lesson' | 'practice', minutesAgo: number) => ({
  kind,
  finishedAt: at(minutesAgo),
});

describe('judgeResult', () => {
  it('R30, D7: an unlocked lesson done at a normal pace is accepted, with the catalog minutes', () => {
    expect(judge(lesson('sb-1-01'))).toEqual({
      status: 'accepted',
      flags: [],
      localDate: '2027-01-20',
      minutes: 4,
      isRepeat: false,
      countsForChallenge: true,
    });
  });

  it('D12: the day is the finish time in the saved time zone, not UTC', () => {
    // 21:30 UTC on Jan 19 is 01:30 on Jan 20 in Yerevan (UTC+4).
    const r = {
      ...lesson('sb-1-01'),
      startedAt: '2027-01-19T21:20:00Z',
      finishedAt: '2027-01-19T21:30:00Z',
    };
    expect(judge(r).localDate).toBe('2027-01-20');
    expect(judge(r, ctx({ timeZone: 'Europe/London' })).localDate).toBe('2027-01-19');
  });

  it('D10, D11: a finish time more than 5 minutes in the future is rejected and flagged', () => {
    expect(judge(lesson('sb-1-01', -6))).toMatchObject({
      status: 'rejected',
      flags: ['future_clock'],
      minutes: 0,
      countsForChallenge: false,
    });
  });

  it('D10: a finish time exactly 5 minutes ahead is still fine', () => {
    expect(judge(lesson('sb-1-01', -5)).status).toBe('accepted');
  });

  it('R30, D11: a locked lesson is rejected and flagged', () => {
    expect(
      judge(lesson('sb-1-03'), ctx({ completedLessonIds: new Set(['sb-1-01']) })),
    ).toMatchObject({
      status: 'rejected',
      flags: ['locked'],
      minutes: 0,
    });
  });

  it('D47: with no enrollment yet, only the first lesson is unlocked', () => {
    expect(judge(lesson('sb-1-01')).status).toBe('accepted');
    expect(judge(lesson('sb-1-02'))).toMatchObject({ status: 'rejected', flags: ['locked'] });
  });

  it('D96: a lesson opens when every lesson before it is done; a lesson done ahead opens nothing', () => {
    const done = new Set(['sb-1-01', 'sb-1-03']);
    expect(judge(lesson('sb-1-02'), ctx({ completedLessonIds: done })).status).toBe('accepted');
    expect(judge(lesson('sb-1-03'), ctx({ completedLessonIds: done }))).toMatchObject({
      status: 'accepted',
      isRepeat: true,
    });
    expect(judge(lesson('sb-1-04'), ctx({ completedLessonIds: done }))).toMatchObject({
      status: 'rejected',
      flags: ['locked'],
    });
  });

  it('D96 (D41 case): every lesson up to the stored mark stays open, also after an insertion', () => {
    const done = new Set(['sb-1-01', 'sb-1-03']);
    const marks = new Map([['simple-bible', 'sb-1-04']]);
    expect(judge(lesson('sb-1-02'), ctx({ completedLessonIds: done, marks })).status).toBe(
      'accepted',
    );
    expect(judge(lesson('sb-1-04'), ctx({ completedLessonIds: done, marks })).status).toBe(
      'accepted',
    );
    expect(judge(lesson('sb-1-05'), ctx({ completedLessonIds: done, marks })).status).toBe(
      'rejected',
    );
  });

  it('D16: finishing the last lesson of a level unlocks the first of the next', () => {
    const done = new Set(catalog.filter((l) => l.level === 1).map((l) => l.lessonId));
    expect(judge(lesson('sb-2-01', 10, 300), ctx({ completedLessonIds: done }))).toMatchObject({
      status: 'accepted',
      minutes: 5,
    });
  });

  it('D46: a lesson the catalog does not know is rejected as unknown_lesson, not locked', () => {
    expect(judge(lesson('sb-9-99'))).toMatchObject({
      status: 'rejected',
      flags: ['unknown_lesson'],
    });
  });

  it('D46: a known lesson sent under another course is unknown too', () => {
    expect(judge({ ...lesson('sb-1-01'), courseId: 'deeper-bible' })).toMatchObject({
      status: 'rejected',
      flags: ['unknown_lesson'],
    });
  });

  it('D46: a lesson result without a lesson ID is unknown', () => {
    expect(judge({ ...lesson('sb-1-01'), lessonId: null })).toMatchObject({
      status: 'rejected',
      flags: ['unknown_lesson'],
    });
  });

  it('D11: a locked lesson with a future clock is rejected with both flags', () => {
    expect(judge(lesson('sb-1-05', -10)).flags).toEqual(['future_clock', 'locked']);
  });

  it('R30, D10, D11: just under 5 seconds per exercise is progress only and flagged', () => {
    // The catalog says 6 exercises: at least 30 seconds. The phone's count is ignored.
    expect(judge({ ...lesson('sb-1-01', 10, 29.999), exerciseCount: 1 })).toEqual({
      status: 'progress_only',
      flags: ['too_fast'],
      localDate: '2027-01-20',
      minutes: 0,
      isRepeat: false,
      countsForChallenge: false,
    });
  });

  it('R30, D10: exactly 5 seconds per exercise is enough', () => {
    expect(judge(lesson('sb-1-01', 10, 30)).status).toBe('accepted');
  });

  it('R30, D10: the lessons from the beta report (6 exercises in 59 s and 81 s) are accepted', () => {
    expect(judge(lesson('sb-1-01', 10, 59)).status).toBe('accepted');
    expect(judge(lesson('sb-1-01', 10, 81)).status).toBe('accepted');
  });

  it('R30, D10: an 11th accepted lesson within the hour is progress only and flagged', () => {
    const ten = Array.from({ length: 10 }, (_, i) => accepted('lesson', 15 + i * 4));
    expect(judge(lesson('sb-1-01'), ctx({ recentAccepted: ten }))).toMatchObject({
      status: 'progress_only',
      flags: ['rate_limit'],
    });
  });

  it('R30, D10: a 10th lesson within the hour is still accepted', () => {
    const nine = Array.from({ length: 9 }, (_, i) => accepted('lesson', 15 + i * 4));
    expect(judge(lesson('sb-1-01'), ctx({ recentAccepted: nine })).status).toBe('accepted');
  });

  it('D10: lessons more than 60 minutes before this one, and Practice, do not count toward the lesson limit', () => {
    const recent = [
      ...Array.from({ length: 9 }, (_, i) => accepted('lesson', 15 + i * 4)),
      accepted('lesson', 71),
      ...Array.from({ length: 5 }, () => accepted('practice', 20)),
    ];
    expect(judge(lesson('sb-1-01'), ctx({ recentAccepted: recent })).status).toBe('accepted');
  });

  it('D10: a lesson exactly 60 minutes before this one still counts toward the limit', () => {
    // This lesson finished 10 minutes ago; the last one in the list, 70 minutes ago.
    const recent = [
      ...Array.from({ length: 9 }, (_, i) => accepted('lesson', 15 + i * 4)),
      accepted('lesson', 70),
    ];
    expect(judge(lesson('sb-1-01'), ctx({ recentAccepted: recent }))).toMatchObject({
      status: 'progress_only',
      flags: ['rate_limit'],
    });
  });

  it('D10, D48: accepted lessons that finished after this one do not count toward its limit', () => {
    // An offline result arrives late: ten lessons were accepted after it finished.
    const later = Array.from({ length: 10 }, (_, i) => accepted('lesson', 5 + i * 3));
    expect(judge(lesson('sb-1-01', 40), ctx({ recentAccepted: later })).status).toBe('accepted');
  });

  it('R31, D12, D45: older than 48 hours is progress only with the late flag', () => {
    expect(judge(lesson('sb-1-01', 48 * 60 + 1))).toMatchObject({
      status: 'progress_only',
      flags: ['late'],
      minutes: 0,
      countsForChallenge: false,
    });
  });

  it('R31, D12: exactly 48 hours old still counts', () => {
    expect(judge(lesson('sb-1-01', 48 * 60))).toMatchObject({ status: 'accepted', minutes: 4 });
  });

  it('D11: too fast and late together are progress only with both flags', () => {
    expect(judge(lesson('sb-1-01', 49 * 60, 29)).flags).toEqual(['too_fast', 'late']);
  });

  it('D9, R39: a repeat counts its minutes but no challenge points', () => {
    expect(judge(lesson('sb-1-01'), ctx({ completedLessonIds: new Set(['sb-1-01']) }))).toEqual({
      status: 'accepted',
      flags: [],
      localDate: '2027-01-20',
      minutes: 4,
      isRepeat: true,
      countsForChallenge: false,
    });
  });

  it('D9: a repeat still has to pass the R30 checks', () => {
    const done = ctx({ completedLessonIds: new Set(['sb-1-01']) });
    expect(judge(lesson('sb-1-01', 10, 20), done)).toMatchObject({
      status: 'progress_only',
      flags: ['too_fast'],
      isRepeat: true,
    });
  });

  it('D8, D10, R39: Practice counts ceil(items / 3) minutes and challenge points', () => {
    expect(judge(practice(7))).toEqual({
      status: 'accepted',
      flags: [],
      localDate: '2027-01-20',
      minutes: 3,
      isRepeat: false,
      countsForChallenge: true,
    });
  });

  it('D10: Practice under 5 seconds per item is progress only and flagged', () => {
    expect(judge(practice(12, 10, 59))).toMatchObject({
      status: 'progress_only',
      flags: ['too_fast'],
    });
    expect(judge(practice(12, 10, 60)).status).toBe('accepted');
  });

  it('D8, D10: a Practice session over 30 items is progress only and flagged too_long', () => {
    expect(judge(practice(31, 10, 600))).toMatchObject({
      status: 'progress_only',
      flags: ['too_long'],
      minutes: 0,
    });
    // 30 items is the largest session the app makes: 10 minutes.
    expect(judge(practice(30, 10, 600))).toMatchObject({ status: 'accepted', minutes: 10 });
  });

  it('D10, D71: an empty Practice session is rejected and earns no streak or challenge points', () => {
    expect(judge(practice(0, 10, 0))).toEqual({
      status: 'rejected',
      flags: ['empty'],
      localDate: '2027-01-20',
      minutes: 0,
      isRepeat: false,
      countsForChallenge: false,
    });
  });

  it('D10: an 11th Practice session within the hour is flagged; lessons do not count', () => {
    const tenPractice = Array.from({ length: 10 }, (_, i) => accepted('practice', 15 + i * 4));
    expect(judge(practice(6), ctx({ recentAccepted: tenPractice }))).toMatchObject({
      status: 'progress_only',
      flags: ['rate_limit'],
    });
    const tenLessons = Array.from({ length: 10 }, (_, i) => accepted('lesson', 15 + i * 4));
    expect(judge(practice(6), ctx({ recentAccepted: tenLessons })).status).toBe('accepted');
  });

  it('D52: a result with an unreadable time is rejected and flagged, dated today', () => {
    const rejected = {
      status: 'rejected',
      flags: ['invalid_time'],
      localDate: '2027-01-20',
      minutes: 0,
      isRepeat: false,
      countsForChallenge: false,
    };
    expect(judge({ ...lesson('sb-1-01'), finishedAt: 'soon' })).toEqual(rejected);
    expect(judge({ ...lesson('sb-1-01'), startedAt: 'earlier' })).toEqual(rejected);
  });

  it("D52: a time the database can't store (before 2000 or after 9999) counts as unreadable", () => {
    const rejected = { status: 'rejected', flags: ['invalid_time'], localDate: '2027-01-20' };
    expect(judge({ ...lesson('sb-1-01'), startedAt: '0000-01-01T00:00:00Z' })).toMatchObject(
      rejected,
    );
    expect(judge({ ...lesson('sb-1-01'), finishedAt: '0001-01-01T00:10:00Z' })).toMatchObject(
      rejected,
    );
    expect(judge({ ...lesson('sb-1-01'), startedAt: '1999-12-31T23:59:59Z' })).toMatchObject(
      rejected,
    );
    expect(judge({ ...lesson('sb-1-01'), finishedAt: '+010000-01-01T00:00:00Z' })).toMatchObject(
      rejected,
    );
    expect(readableTime('2000-01-01T00:00:00Z')).toBe(Date.UTC(2000, 0, 1));
    expect(readableTime('garbled')).toBeNull();
  });

  it('D2: an unreadable server time or saved time zone is an error, not a verdict', () => {
    expect(judgeResult(lesson('sb-1-01'), ctx({ now: 'now' }))).toEqual({
      ok: false,
      error: { kind: 'invalid_context' },
    });
    expect(judgeResult(lesson('sb-1-01'), ctx({ timeZone: 'Mars/Olympus' })).ok).toBe(false);
  });
});

describe('flagsForReview', () => {
  it('D45, D52: late is not a review flag; the others, invalid_time included, are', () => {
    expect(flagsForReview(['too_fast', 'late'])).toEqual(['too_fast']);
    expect(flagsForReview(['late'])).toEqual([]);
    expect(
      flagsForReview(['future_clock', 'invalid_time', 'locked', 'unknown_lesson', 'rate_limit']),
    ).toEqual(['future_clock', 'invalid_time', 'locked', 'unknown_lesson', 'rate_limit']);
  });
});

describe('judgeBatch', () => {
  const verdictsOf = (results: ResultToJudge[], context = ctx()) => {
    const r = judgeBatch(results, context);
    if (!r.ok) throw new Error(JSON.stringify(r.error));
    return r.value;
  };

  it('D48: an offline history of several lessons uploads in order after sign-up', () => {
    // Sent newest first; three days old, two days ago, and today.
    const history = [lesson('sb-1-03', 30), lesson('sb-1-02', 47 * 60), lesson('sb-1-01', 72 * 60)];
    const out = verdictsOf(history);
    expect(out.map((v) => [v.clientResultId, v.verdict.status, v.verdict.flags])).toEqual([
      ['sb-1-01', 'progress_only', ['late']], // too old to count, but it still unlocks lesson 2
      ['sb-1-02', 'accepted', []],
      ['sb-1-03', 'accepted', []],
    ]);
    expect(out.map((v) => v.verdict.localDate)).toEqual(['2027-01-17', '2027-01-18', '2027-01-20']);
  });

  it('D48: a rejected lesson unlocks nothing', () => {
    // Lesson 2 finished before lesson 1, so it was still locked when judged.
    const out = verdictsOf([lesson('sb-1-01', 10), lesson('sb-1-02', 20)]);
    expect(out.map((v) => [v.clientResultId, v.verdict.status])).toEqual([
      ['sb-1-02', 'rejected'],
      ['sb-1-01', 'accepted'],
    ]);
  });

  it('D48, D9: a lesson finished twice in one batch is a repeat the second time', () => {
    const out = verdictsOf([lesson('sb-1-01', 30, 300, 'a'), lesson('sb-1-01', 10, 300, 'b')]);
    expect(
      out.map((v) => [v.clientResultId, v.verdict.isRepeat, v.verdict.countsForChallenge]),
    ).toEqual([
      ['a', false, true],
      ['b', true, false],
    ]);
  });

  it('D48, R30: accepted results earlier in the batch count toward the hourly limit', () => {
    // Eleven lessons, three minutes apart, all within the hour.
    const eleven = Array.from({ length: 11 }, (_, i) =>
      lesson(catalog[i]?.lessonId ?? '', 40 - i * 3, 150),
    );
    const out = verdictsOf(eleven);
    expect(out.slice(0, 10).every((v) => v.verdict.status === 'accepted')).toBe(true);
    expect(out[10]?.verdict).toMatchObject({ status: 'progress_only', flags: ['rate_limit'] });
  });

  it('D13: the same result twice in one batch gets the first verdict and counts once', () => {
    const out = verdictsOf([lesson('sb-1-01', 10, 300, 'x'), lesson('sb-1-01', 10, 300, 'x')]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      clientResultId: 'x',
      verdict: { status: 'accepted', isRepeat: false },
    });
  });

  it('D48: results with the same finish time keep the order they were sent in', () => {
    const out = verdictsOf([lesson('sb-1-01', 10, 300, 'first'), practice(6, 10, 300, 'second')]);
    expect(out.map((v) => v.clientResultId)).toEqual(['first', 'second']);
  });

  it('D52: one unreadable result is rejected on its own; the rest of the batch is judged', () => {
    const out = verdictsOf([
      { ...lesson('sb-1-01', 30, 300, 'bad'), finishedAt: 'x' },
      lesson('sb-1-01', 20),
      { ...lesson('sb-1-02', 15, 300, 'bad2'), startedAt: 'y' },
      lesson('sb-1-02', 10),
    ]);
    expect(out.map((v) => [v.clientResultId, v.verdict.status, v.verdict.flags])).toEqual([
      ['sb-1-01', 'accepted', []],
      ['bad2', 'rejected', ['invalid_time']],
      ['sb-1-02', 'accepted', []],
      ['bad', 'rejected', ['invalid_time']],
    ]);
  });

  it('D2: an unreadable saved time zone makes the batch an error', () => {
    expect(judgeBatch([lesson('sb-1-01')], ctx({ timeZone: 'Mars/Olympus' }))).toEqual({
      ok: false,
      error: { kind: 'invalid_context' },
    });
  });
});

describe('R33: flagged for review, not blocked', () => {
  it('R33: unusual patterns keep their progress and are flagged, not rejected', () => {
    const recent = Array.from({ length: 10 }, (_, i) => accepted('lesson', 15 + i * 4));
    const unusual = [
      judge(lesson('sb-1-01', 10, 29)), // too fast
      judge(lesson('sb-1-01'), ctx({ recentAccepted: recent })), // rate limit
      judge(lesson('sb-1-01', 60 * 49)), // late
      judge(practice(31, 10, 600)), // too long
    ];
    for (const v of unusual) {
      expect(v.status).toBe('progress_only');
      expect(v.flags).toHaveLength(1);
    }
  });

  it('R33: the R30 and R31 numbers are the starting values in the config module', () => {
    expect([LESSON_SECONDS_PER_EXERCISE, MAX_LESSONS_PER_HOUR, LATE_WINDOW_HOURS]).toEqual([
      5, 10, 48,
    ]);
    expect(PRACTICE_MAX_ITEMS).toBe(30);
  });
});

describe('People of the Bible (D96)', () => {
  // A person whose lessons sit deep in the course, out of course order.
  const person = { personId: 'david', lessonIds: ['sb-1-09', 'sb-1-11', 'sb-1-10'] };
  const withDavid = (over: Partial<JudgeContext> = {}) => ctx({ people: [person], ...over });

  it("D96: a person's first lesson is accepted even though the course road has not reached it", () => {
    expect(judge(lesson('sb-1-09'), withDavid())).toMatchObject({
      status: 'accepted',
      minutes: 4,
      isRepeat: false,
      countsForChallenge: true,
    });
    expect(judge(lesson('sb-1-09'))).toMatchObject({ status: 'rejected', flags: ['locked'] });
  });

  it("D96: a person's next lesson is refused until the one before it is done", () => {
    expect(judge(lesson('sb-1-11'), withDavid())).toMatchObject({ flags: ['locked'] });
    const done = new Set(['sb-1-09']);
    expect(judge(lesson('sb-1-11'), withDavid({ completedLessonIds: done })).status).toBe(
      'accepted',
    );
    // sb-1-10 comes after sb-1-11 in David's story, not after sb-1-09.
    expect(judge(lesson('sb-1-10'), withDavid({ completedLessonIds: done })).status).toBe(
      'rejected',
    );
  });

  it('D96, D9: a lesson already done is a repeat: minutes count, challenge points do not', () => {
    const done = new Set(['sb-1-09']);
    expect(judge(lesson('sb-1-09'), withDavid({ completedLessonIds: done }))).toMatchObject({
      status: 'accepted',
      isRepeat: true,
      countsForChallenge: false,
    });
  });

  it('D96, R23: a lesson the catalog lacks is skipped in the chain', () => {
    const withGap = { personId: 'david', lessonIds: ['sb-1-09', 'sb-9-99', 'sb-1-11'] };
    const done = new Set(['sb-1-09']);
    expect(
      judge(lesson('sb-1-11'), ctx({ people: [withGap], completedLessonIds: done })).status,
    ).toBe('accepted');
  });

  it('D96: the batch says whether each lesson was open on its course road', () => {
    const r = judgeBatch([lesson('sb-1-01', 20), lesson('sb-1-09', 10)], withDavid());
    if (!r.ok) throw new Error('batch');
    expect(r.value.map((v) => [v.clientResultId, v.verdict.status, v.openInCourse])).toEqual([
      ['sb-1-01', 'accepted', true],
      ['sb-1-09', 'accepted', false],
    ]);
  });

  it('D96, D48: person lessons made offline and sent in reverse order are all accepted', () => {
    // Finished 09 → 11 → 10 (David's order), sent newest first.
    const sent = [lesson('sb-1-10', 10), lesson('sb-1-11', 25), lesson('sb-1-09', 40)];
    const r = judgeBatch(sent, withDavid());
    if (!r.ok) throw new Error('batch');
    expect(r.value.map((v) => [v.clientResultId, v.verdict.status])).toEqual([
      ['sb-1-09', 'accepted'],
      ['sb-1-11', 'accepted'],
      ['sb-1-10', 'accepted'],
    ]);
  });

  it('D96, D48: a chain split across two syncs is accepted in the second', () => {
    const first = judgeBatch([lesson('sb-1-09', 40)], withDavid());
    if (!first.ok) throw new Error('batch');
    const second = judgeBatch(
      [lesson('sb-1-11', 10)],
      withDavid({ completedLessonIds: new Set(['sb-1-09']) }),
    );
    expect(second.ok && second.value[0]?.verdict.status).toBe('accepted');
  });
});
