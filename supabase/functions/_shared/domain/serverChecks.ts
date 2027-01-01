// GENERATED – do not edit. Copied from src/domain/serverChecks.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { heroesPaidAt, needsHeroesSubscription } from './heroAccess.ts';
import {
  FUTURE_CLOCK_TOLERANCE_MINUTES,
  LATE_WINDOW_HOURS,
  MAX_LESSONS_PER_HOUR,
  MAX_PRACTICE_PER_HOUR,
  PRACTICE_ITEMS_PER_MINUTE,
  PRACTICE_MAX_ITEMS,
} from './config.ts';
import { isBeforeAccount } from './beforeAccount.ts';
import { minSeconds as leastSeconds } from './pace.ts';
import { err, ok, type Result } from './result.ts';
import { localDateFor, type LocalDate } from './time.ts';
import { courseLessonStates } from './unlock.ts';

/* How the server judges a finished lesson or Practice session (R30–R33, D7–D12, D46–D48).
   Everything here is server-side fact: the phone's minutes, exercise count for lessons and
   "repeat" mark are never trusted. */

export type Flag =
  | 'future_clock'
  | 'invalid_time'
  | 'locked'
  | 'unknown_lesson'
  | 'empty'
  | 'too_fast'
  | 'too_long'
  | 'rate_limit'
  | 'late'
  /** D104: finished before the account was made; counts in full while the account is new. */
  | 'before_account'
  /** D108: a paid Heroes lesson finished outside every verified paid period of this account. */
  | 'heroes_locked';

export type Verdict = {
  status: 'accepted' | 'progress_only' | 'rejected';
  flags: Flag[];
  /** The finish time's date in the saved time zone (D12), by the server's times (D10, D52). */
  localDate: LocalDate;
  /** Minutes added to that day: 0 unless accepted (D11). */
  minutes: number;
  /** The lesson was already completed before this result (D9). */
  isRepeat: boolean;
  countsForChallenge: boolean;
};

/** One row of the server's `lessons_catalog`. */
export type CatalogLesson = {
  lessonId: string;
  courseId: string;
  level: number;
  position: number;
  estMinutes: number;
  exerciseCount: number;
};

/** A result as the phone sent it. */
export type ResultToJudge = {
  clientResultId: string;
  kind: 'lesson' | 'practice';
  courseId: string;
  lessonId: string | null;
  startedAt: string;
  finishedAt: string;
  /** Practice: items answered. Ignored for lessons, which use the catalog's count. */
  exerciseCount: number;
};

export type JudgeContext = {
  /** The server's time when the result arrived (`received_at`). */
  now: string;
  /** The user's saved time zone (D2). */
  timeZone: string;
  /** The catalog the server serves, any order. */
  catalog: readonly CatalogLesson[];
  /** Lessons this user completed (accepted or progress_only), any course. */
  completedLessonIds: ReadonlySet<string>;
  /** This user's accepted results, for the hourly limits. */
  recentAccepted: readonly { kind: 'lesson' | 'practice'; finishedAt: string }[];
  /** D104: when the account was made (the server's own time); without it, no exception. */
  accountCreatedAt?: string;
  /**
   * D108: this account's verified Bible Heroes paid periods (claimed purchases, test purchases
   * included). A paid Heroes lesson counts only when it finished inside one. `sync` always passes
   * them; a caller that leaves them out (unit tests of other rules) skips this check.
   */
  heroesPeriods?: readonly { start: string; end: string }[];
};

/** The server's own time or the saved time zone is unreadable: nothing can be judged. */
export type JudgeError = { kind: 'invalid_context' };

// The range Postgres stores and a phone can plausibly send; anything else is unreadable (D52).
const EARLIEST = Date.UTC(2000, 0, 1);
const LATEST = Date.UTC(9999, 11, 31, 23, 59, 59, 999);

/** A result's time in milliseconds, or null if it can't be read or stored (D52). */
export function readableTime(iso: string): number | null {
  const t = Date.parse(iso);
  return t >= EARLIEST && t <= LATEST ? t : null;
}

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;

/** The times the server judges and stores a result by (D10, D52, D54). */
export type ServerTimes = {
  startedAt: string;
  finishedAt: string;
  /** The phone's clock was fast by more than the tolerance: kept as a review flag (R33). */
  futureClock: boolean;
  /** A time couldn't be read: both are the server's time (D52, D54). */
  unreadable: boolean;
};

/**
 * D10 (changed Dec 31, 2026): a wrong phone clock never loses a result. A finish time after the
 * server's clock (a phone set fast) moves back to the server's time, and the start moves with it,
 * so the session keeps its length. A slow clock can't be told from a session done offline, so its
 * times stay as sent (R31 judges them). An unreadable time becomes the server's time (D52, D54).
 */
export function serverTimes(
  result: Pick<ResultToJudge, 'startedAt' | 'finishedAt'>,
  now: string,
): ServerTimes {
  const at = Date.parse(now);
  const started = readableTime(result.startedAt);
  const finished = readableTime(result.finishedAt);
  if (started === null || finished === null) {
    return { startedAt: now, finishedAt: now, futureClock: false, unreadable: true };
  }
  const shift = Math.max(0, finished - at);
  return {
    startedAt: new Date(started - shift).toISOString(),
    finishedAt: new Date(finished - shift).toISOString(),
    futureClock: shift > FUTURE_CLOCK_TOLERANCE_MINUTES * MS_PER_MINUTE,
    unreadable: false,
  };
}

type LessonCheck =
  { kind: 'unknown' } | { kind: 'locked' } | { kind: 'unlocked'; lesson: CatalogLesson };

function checkLesson(result: ResultToJudge, ctx: JudgeContext): LessonCheck {
  const course = ctx.catalog
    .filter((l) => l.courseId === result.courseId)
    .sort((a, b) => a.level - b.level || a.position - b.position);
  const lesson = course.find((l) => l.lessonId === result.lessonId);
  if (lesson === undefined) return { kind: 'unknown' };
  // R4, D41; D98: People of the Bible opens per person.
  const state = courseLessonStates(
    result.courseId,
    course.map((l) => ({ id: l.lessonId, level: l.level })),
    ctx.completedLessonIds,
  ).find((s) => s.id === lesson.lessonId)?.state;
  return state === 'locked' ? { kind: 'locked' } : { kind: 'unlocked', lesson };
}

/** D108: a paid Heroes lesson (repeats too) needs a verified paid period at its finish time. */
function heroesAllowed(lesson: CatalogLesson, finished: number, ctx: JudgeContext): boolean {
  if (ctx.heroesPeriods === undefined) return true;
  if (!needsHeroesSubscription({ course: lesson.courseId, position: lesson.position })) return true;
  return heroesPaidAt(ctx.heroesPeriods, new Date(finished).toISOString());
}

/** Judges one result (D10–D12). Rejections first, then the progress-only checks. */
export function judgeResult(result: ResultToJudge, ctx: JudgeContext): Result<Verdict, JudgeError> {
  const now = Date.parse(ctx.now);
  const today = localDateFor(ctx.now, ctx.timeZone);
  if (today === null) return err({ kind: 'invalid_context' });

  // D10, D52: judged by the server's times; a wrong or unreadable phone time never rejects.
  const times = serverTimes(result, ctx.now);
  const started = Date.parse(times.startedAt);
  const finished = Date.parse(times.finishedAt);
  const localDate = localDateFor(times.finishedAt, ctx.timeZone) ?? today;
  // D104: made before a new account: no 48-hour window, and never a challenge point.
  const beforeAccount = isBeforeAccount(finished, ctx.now, ctx.accountCreatedAt);

  const isLesson = result.kind === 'lesson';
  const lessonCheck: LessonCheck | null = isLesson ? checkLesson(result, ctx) : null;
  const isRepeat =
    isLesson && result.lessonId !== null && ctx.completedLessonIds.has(result.lessonId);
  const verdict = (status: Verdict['status'], flags: Flag[], minutes: number): Verdict => ({
    status,
    flags,
    localDate,
    minutes,
    isRepeat,
    countsForChallenge: status === 'accepted' && !isRepeat && !beforeAccount,
  });

  // R33: flagged for the developer review, never blocked.
  const timeFlags: Flag[] = times.unreadable
    ? ['invalid_time']
    : times.futureClock
      ? ['future_clock']
      : [];
  const noteFlags: Flag[] = beforeAccount ? [...timeFlags, 'before_account'] : timeFlags;

  // Rejected: nothing counts (D11, D46). Never because of the time (D10, D52).
  const rejectFlags: Flag[] = [];
  if (lessonCheck?.kind === 'unknown') rejectFlags.push('unknown_lesson');
  if (lessonCheck?.kind === 'locked') rejectFlags.push('locked');
  if (lessonCheck?.kind === 'unlocked' && !heroesAllowed(lessonCheck.lesson, finished, ctx)) {
    rejectFlags.push('heroes_locked');
  }
  if (!isLesson && result.exerciseCount < 1) rejectFlags.push('empty');
  if (rejectFlags.length > 0) return ok(verdict('rejected', [...noteFlags, ...rejectFlags], 0));

  // D52: with an unreadable time nothing can be timed: the completion counts, minutes don't.
  if (times.unreadable) return ok(verdict('progress_only', timeFlags, 0));

  // Progress only: completion counts, minutes don't (D10–D12).
  const lesson = lessonCheck?.kind === 'unlocked' ? lessonCheck.lesson : null;
  // R30, D10: the same rule the phone's preview uses; a lesson's count is the catalog's.
  const minSeconds = leastSeconds(
    result.kind,
    lesson ? lesson.exerciseCount : result.exerciseCount,
  );
  const perHour = isLesson ? MAX_LESSONS_PER_HOUR : MAX_PRACTICE_PER_HOUR;
  const inLastHour = ctx.recentAccepted.filter((r) => {
    const t = Date.parse(r.finishedAt);
    return r.kind === result.kind && t <= finished && finished - t <= MS_PER_HOUR;
  }).length;

  const flags: Flag[] = [...noteFlags];
  if (finished - started < minSeconds * 1000) flags.push('too_fast');
  if (!isLesson && result.exerciseCount > PRACTICE_MAX_ITEMS) flags.push('too_long');
  if (inLastHour >= perHour) flags.push('rate_limit');
  if (!beforeAccount && now - finished > LATE_WINDOW_HOURS * MS_PER_HOUR) flags.push('late');
  if (flags.length > noteFlags.length) return ok(verdict('progress_only', flags, 0));

  const minutes = lesson
    ? lesson.estMinutes
    : Math.ceil(result.exerciseCount / PRACTICE_ITEMS_PER_MINUTE);
  return ok(verdict('accepted', noteFlags, minutes));
}

/**
 * Judges a batch oldest first (D48). A lesson judged accepted or progress_only is completed, and
 * unlocks the next, before the next result is judged; accepted results count toward the hourly
 * limits of later ones. The same `clientResultId` twice is judged once (D13).
 */
export function judgeBatch(
  results: readonly ResultToJudge[],
  ctx: JudgeContext,
): Result<{ clientResultId: string; verdict: Verdict }[], JudgeError> {
  // Array.prototype.sort is stable: equal finish times keep the order they were sent in. The
  // phone's own times keep its order even when a fast clock moves them (D10). Unreadable finish
  // times go last (D52).
  const key = (r: ResultToJudge) => readableTime(r.finishedAt) ?? Infinity;
  const ordered = [...results].sort((a, b) => (key(a) === key(b) ? 0 : key(a) < key(b) ? -1 : 1));
  const completed = new Set(ctx.completedLessonIds);
  const recent = [...ctx.recentAccepted];
  const seen = new Set<string>();
  const out: { clientResultId: string; verdict: Verdict }[] = [];

  for (const result of ordered) {
    if (seen.has(result.clientResultId)) continue;
    seen.add(result.clientResultId);
    const judged = judgeResult(result, {
      ...ctx,
      completedLessonIds: completed,
      recentAccepted: recent,
    });
    if (!judged.ok) return judged;
    const verdict = judged.value;
    if (result.kind === 'lesson' && result.lessonId !== null && verdict.status !== 'rejected') {
      completed.add(result.lessonId);
    }
    if (verdict.status === 'accepted') {
      recent.push({ kind: result.kind, finishedAt: serverTimes(result, ctx.now).finishedAt });
    }
    out.push({ clientResultId: result.clientResultId, verdict });
  }
  return ok(out);
}

/** The flags stored for the developer review (R33). `late` is normal, not suspicious (D45). */
export function flagsForReview(flags: readonly Flag[]): Flag[] {
  return flags.filter((f) => f !== 'late');
}
