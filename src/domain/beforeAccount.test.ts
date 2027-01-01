import {
  BEFORE_ACCOUNT_DAYS,
  BEFORE_ACCOUNT_MAX_AGE_DAYS,
  LATE_WINDOW_HOURS,
} from './config.ts';
import { isBeforeAccount } from './beforeAccount.ts';
import {
  judgeBatch,
  judgeResult,
  type CatalogLesson,
  type JudgeContext,
  type ResultToJudge,
  type Verdict,
} from './serverChecks.ts';

const NOW = '2027-01-20T12:00:00.000Z';
const DAY = 24 * 60;
const at = (minutesBeforeNow: number) =>
  new Date(Date.parse(NOW) - minutesBeforeNow * 60_000).toISOString();

const catalog: CatalogLesson[] = Array.from({ length: 12 }, (_, i) => ({
  lessonId: `sb-1-${String(i + 1).padStart(2, '0')}`,
  courseId: 'simple-bible',
  level: 1,
  position: i + 1,
  estMinutes: 4,
  exerciseCount: 6,
}));

function lesson(n: number, minutesAgo: number, seconds = 300): ResultToJudge {
  const finishedAt = at(minutesAgo);
  const lessonId = `sb-1-${String(n).padStart(2, '0')}`;
  return {
    clientResultId: `${lessonId}-${minutesAgo}`,
    kind: 'lesson',
    courseId: 'simple-bible',
    lessonId,
    startedAt: new Date(Date.parse(finishedAt) - seconds * 1000).toISOString(),
    finishedAt,
    exerciseCount: 6,
  };
}

function practice(minutesAgo: number): ResultToJudge {
  const finishedAt = at(minutesAgo);
  return {
    clientResultId: `p-${minutesAgo}`,
    kind: 'practice',
    courseId: 'simple-bible',
    lessonId: null,
    startedAt: new Date(Date.parse(finishedAt) - 300_000).toISOString(),
    finishedAt,
    exerciseCount: 9,
  };
}

const ctx = (accountCreatedAt: string | undefined, over: Partial<JudgeContext> = {}) => ({
  now: NOW,
  timeZone: 'Asia/Yerevan',
  catalog,
  completedLessonIds: new Set<string>(),
  recentAccepted: [],
  ...(accountCreatedAt === undefined ? {} : { accountCreatedAt }),
  ...over,
});

function judge(result: ResultToJudge, context: JudgeContext): Verdict {
  const r = judgeResult(result, context);
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
}

describe('isBeforeAccount', () => {
  const created = at(2 * DAY);
  const finished = (minutesAgo: number) => Date.parse(at(minutesAgo));

  it('D104: finished before a new account was made, within a year: yes', () => {
    expect(isBeforeAccount(finished(10 * DAY), NOW, created)).toBe(true);
    expect(isBeforeAccount(finished(BEFORE_ACCOUNT_MAX_AGE_DAYS * DAY), NOW, created)).toBe(true);
  });

  it('D104: finished after the account was made: no', () => {
    expect(isBeforeAccount(finished(DAY), NOW, created)).toBe(false);
    expect(isBeforeAccount(Date.parse(created), NOW, created)).toBe(false);
  });

  it('D104: only while the account is at most 7 days old', () => {
    const old = at(BEFORE_ACCOUNT_DAYS * DAY);
    const older = at(BEFORE_ACCOUNT_DAYS * DAY + 1);
    expect(isBeforeAccount(finished(20 * DAY), NOW, old)).toBe(true);
    expect(isBeforeAccount(finished(20 * DAY), NOW, older)).toBe(false);
  });

  it('D104: only for results at most 365 days old', () => {
    expect(isBeforeAccount(finished(BEFORE_ACCOUNT_MAX_AGE_DAYS * DAY + 1), NOW, created)).toBe(
      false,
    );
  });

  it('D104: no creation time, an unreadable one, or one in the future: no', () => {
    expect(isBeforeAccount(finished(10 * DAY), NOW, undefined)).toBe(false);
    expect(isBeforeAccount(finished(10 * DAY), NOW, 'not a time')).toBe(false);
    expect(isBeforeAccount(finished(10 * DAY), NOW, at(-60))).toBe(false);
  });
});

describe('judgeResult with the account creation time (D104)', () => {
  const created = at(DAY);

  it('D104: a lesson from 10 days before a new account counts in full on its own date', () => {
    expect(judge(lesson(1, 10 * DAY), ctx(created))).toEqual({
      status: 'accepted',
      flags: ['before_account'],
      localDate: '2027-01-10',
      minutes: 4,
      isRepeat: false,
      countsForChallenge: false,
    });
  });

  it('D104: Practice from before a new account counts too', () => {
    expect(judge(practice(5 * DAY), ctx(created))).toMatchObject({
      status: 'accepted',
      flags: ['before_account'],
      minutes: 3,
      countsForChallenge: false,
    });
  });

  it('D104: never a challenge point, even within 48 hours', () => {
    const fresh = at(30);
    expect(judge(lesson(1, 60), ctx(fresh))).toMatchObject({
      status: 'accepted',
      flags: ['before_account'],
      countsForChallenge: false,
    });
  });

  it('R31, D12: without the creation time, the same lesson is late (the old rule)', () => {
    expect(judge(lesson(1, 10 * DAY), ctx(undefined))).toMatchObject({
      status: 'progress_only',
      flags: ['late'],
      minutes: 0,
    });
  });

  it('D104: an account older than 7 days: late, as usual', () => {
    expect(judge(lesson(1, 10 * DAY), ctx(at(8 * DAY)))).toMatchObject({
      status: 'progress_only',
      flags: ['late'],
    });
  });

  it('D104: made after the account (signed out, then signed in again): late, as usual', () => {
    expect(judge(lesson(1, 3 * DAY), ctx(at(5 * DAY)))).toMatchObject({
      status: 'progress_only',
      flags: ['late'],
      minutes: 0,
    });
  });

  it('D104: older than 365 days: late, as usual', () => {
    expect(
      judge(lesson(1, (BEFORE_ACCOUNT_MAX_AGE_DAYS + 1) * DAY), ctx(created)),
    ).toMatchObject({ status: 'progress_only', flags: ['late'] });
  });

  it('D104, R30: the pace check still applies; the result is not called late', () => {
    expect(judge(lesson(1, 10 * DAY, 10), ctx(created))).toMatchObject({
      status: 'progress_only',
      flags: ['before_account', 'too_fast'],
      minutes: 0,
    });
  });

  it('D104, R30: a locked lesson is still rejected', () => {
    expect(judge(lesson(3, 10 * DAY), ctx(created))).toMatchObject({
      status: 'rejected',
      flags: ['before_account', 'locked'],
    });
  });

  it('D104: weeks of lessons before the account all count, in order, unlocking the next', () => {
    const results = [1, 2, 3, 4].map((n) => lesson(n, (20 - n) * DAY));
    const judged = judgeBatch(results, ctx(created));
    if (!judged.ok) throw new Error('judge failed');
    expect(judged.value.map((j) => [j.verdict.status, j.verdict.localDate, j.verdict.minutes])).toEqual([
      ['accepted', '2027-01-01', 4],
      ['accepted', '2027-01-02', 4],
      ['accepted', '2027-01-03', 4],
      ['accepted', '2027-01-04', 4],
    ]);
  });

  it('R31: the 48-hour window still exists for everyone else', () => {
    expect(LATE_WINDOW_HOURS).toBe(48);
  });
});
