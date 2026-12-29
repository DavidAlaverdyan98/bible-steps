// GENERATED – do not edit. Copied from src/domain/serverChecks.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import {
  FUTURE_CLOCK_TOLERANCE_MINUTES,
  LATE_WINDOW_HOURS,
  MAX_LESSONS_PER_HOUR,
  MAX_PRACTICE_PER_HOUR,
  PRACTICE_ITEMS_PER_MINUTE,
  PRACTICE_MAX_ITEMS,
} from './config.ts';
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
  | 'late';

export type Verdict = {
  status: 'accepted' | 'progress_only' | 'rejected';
  flags: Flag[];
  /** The finish time's date in the saved time zone (D12); today there for an unreadable time (D52). */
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

/** Judges one result (D10–D12). Rejections first, then the progress-only checks. */
export function judgeResult(result: ResultToJudge, ctx: JudgeContext): Result<Verdict, JudgeError> {
  const now = Date.parse(ctx.now);
  const today = localDateFor(ctx.now, ctx.timeZone);
  if (today === null) return err({ kind: 'invalid_context' });

  // D52: a result with an unreadable time is rejected on its own; the rest of a batch goes on.
  const started = readableTime(result.startedAt);
  const finished = readableTime(result.finishedAt);
  const localDate = finished === null ? null : localDateFor(result.finishedAt, ctx.timeZone);
  if (started === null || finished === null || localDate === null) {
    return ok({
      status: 'rejected',
      flags: ['invalid_time'],
      localDate: today,
      minutes: 0,
      isRepeat: false,
      countsForChallenge: false,
    });
  }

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
    countsForChallenge: status === 'accepted' && !isRepeat,
  });

  // Rejected: nothing counts (D11, D46).
  const rejectFlags: Flag[] = [];
  if (finished - now > FUTURE_CLOCK_TOLERANCE_MINUTES * MS_PER_MINUTE) {
    rejectFlags.push('future_clock');
  }
  if (lessonCheck?.kind === 'unknown') rejectFlags.push('unknown_lesson');
  if (lessonCheck?.kind === 'locked') rejectFlags.push('locked');
  if (!isLesson && result.exerciseCount < 1) rejectFlags.push('empty');
  if (rejectFlags.length > 0) return ok(verdict('rejected', rejectFlags, 0));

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

  const flags: Flag[] = [];
  if (finished - started < minSeconds * 1000) flags.push('too_fast');
  if (!isLesson && result.exerciseCount > PRACTICE_MAX_ITEMS) flags.push('too_long');
  if (inLastHour >= perHour) flags.push('rate_limit');
  if (now - finished > LATE_WINDOW_HOURS * MS_PER_HOUR) flags.push('late');
  if (flags.length > 0) return ok(verdict('progress_only', flags, 0));

  const minutes = lesson
    ? lesson.estMinutes
    : Math.ceil(result.exerciseCount / PRACTICE_ITEMS_PER_MINUTE);
  return ok(verdict('accepted', [], minutes));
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
  // Array.prototype.sort is stable: equal finish times keep the order they were sent in.
  // Unreadable finish times go last; they are rejected on their own (D52).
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
      recent.push({ kind: result.kind, finishedAt: result.finishedAt });
    }
    out.push({ clientResultId: result.clientResultId, verdict });
  }
  return ok(out);
}

/** The flags stored for the developer review (R33). `late` is normal, not suspicious (D45). */
export function flagsForReview(flags: readonly Flag[]): Flag[] {
  return flags.filter((f) => f !== 'late');
}
