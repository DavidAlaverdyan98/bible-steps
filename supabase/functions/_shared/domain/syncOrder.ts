// GENERATED – do not edit. Copied from src/domain/syncOrder.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { HELD_FIRST_RETRY_HOURS, HELD_RETRY_HOURS } from './config.ts';
import type { SessionResult } from './types.ts';

/* D101: what the phone sends, and in which order, when the server can't read some results.
   A refused ("held") result stays on the phone and is retried. Later lessons of its course wait
   behind it, because the server would judge them locked (and the phone would drop them). The
   same lesson done again, or completed on another phone, frees them; the held one then closes
   without ever being counted. */

export type Sendable = Pick<
  SessionResult,
  'clientResultId' | 'kind' | 'courseId' | 'lessonId' | 'finishedAt' | 'sync' | 'held'
>;

export type SendContext = {
  now: string;
  appVersion: string;
  /** Lesson IDs the server has as completed: see `completedOnServer`. */
  completed: ReadonlySet<string>;
};

const MS_PER_HOUR = 3_600_000;

function waitHours(tries: number): number {
  return tries <= 1 ? HELD_FIRST_RETRY_HOURS : HELD_RETRY_HOURS;
}

/** D101: retried 6 hours after it was first held, then once a day, and at once after an update. */
export function heldRetryDue(held: NonNullable<Sendable['held']>, now: string, appVersion: string) {
  if (held.appVersion !== appVersion) return true;
  return Date.parse(now) - Date.parse(held.lastTry) >= waitHours(held.tries) * MS_PER_HOUR;
}

/** The earliest time a held result is due (ISO), for a timer while the app is open; null if none. */
export function nextHeldRetry(results: readonly Sendable[], appVersion: string): string | null {
  const times = results.flatMap((r) => {
    if (r.sync !== 'pending' || !r.held) return [];
    if (r.held.appVersion !== appVersion) return [Date.parse(r.held.lastTry)];
    return [Date.parse(r.held.lastTry) + waitHours(r.held.tries) * MS_PER_HOUR];
  });
  return times.length === 0 ? null : new Date(Math.min(...times)).toISOString();
}

/** Lesson IDs the server has as completed: judged on this phone, or in its last snapshot. */
export function completedOnServer(
  results: readonly Sendable[],
  snapshotLessonIds: Iterable<string>,
): Set<string> {
  const done = new Set(snapshotLessonIds);
  for (const r of results) {
    if ((r.sync === 'accepted' || r.sync === 'progress_only') && r.lessonId) done.add(r.lessonId);
  }
  return done;
}

/** Held lesson results the server doesn't have the lesson of yet: the ones others wait behind. */
function blocking<T extends Sendable>(results: readonly T[], completed: ReadonlySet<string>): T[] {
  return results.filter(
    (r) =>
      r.sync === 'pending' &&
      r.held !== undefined &&
      r.kind === 'lesson' &&
      r.lessonId !== null &&
      !completed.has(r.lessonId),
  );
}

/** A later lesson of the same course that isn't the held lesson itself done again. */
function behind(r: Sendable, held: Sendable): boolean {
  return (
    r !== held &&
    r.kind === 'lesson' &&
    r.courseId === held.courseId &&
    r.lessonId !== held.lessonId &&
    r.finishedAt > held.finishedAt
  );
}

/**
 * D101: the results to send now, oldest first (D48): waiting ones, except held ones not due yet
 * and lessons waiting behind a held lesson of their course.
 */
export function toSend<T extends Sendable>(results: readonly T[], ctx: SendContext): T[] {
  const holders = blocking(results, ctx.completed);
  return results
    .filter(
      (r) =>
        r.sync === 'pending' &&
        (r.held === undefined || heldRetryDue(r.held, ctx.now, ctx.appVersion)) &&
        !holders.some((h) => behind(r, h)),
    )
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
}

/** D100, D101: waiting results that stay on the phone for now: held ones and those behind them. */
export function waitingOnPhone(
  results: readonly Sendable[],
  completed: ReadonlySet<string>,
): Set<string> {
  const holders = blocking(results, completed);
  return new Set(
    results
      .filter(
        (r) => r.sync === 'pending' && (r.held !== undefined || holders.some((h) => behind(r, h))),
      )
      .map((r) => r.clientResultId),
  );
}

/**
 * D101: held lesson results the server already has the lesson of (done again, or on another
 * phone). They close: removed, never counted, so the lesson counts once.
 */
export function toClose(results: readonly Sendable[], completed: ReadonlySet<string>): string[] {
  return results
    .filter(
      (r) =>
        r.sync === 'pending' &&
        r.held !== undefined &&
        r.kind === 'lesson' &&
        r.lessonId !== null &&
        completed.has(r.lessonId),
    )
    .map((r) => r.clientResultId);
}

/** D101: the oldest held lesson still refused after its first retry: Me asks to do it again. */
export function lessonToRedo<T extends Sendable>(
  results: readonly T[],
  completed: ReadonlySet<string>,
): T | null {
  const stuck = blocking(results, completed)
    .filter((r) => (r.held?.tries ?? 0) >= 2)
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
  return stuck[0] ?? null;
}

/** D101: the server couldn't read it: it waits on the phone, one more try counted. */
export function markHeld<T extends Sendable>(result: T, now: string, appVersion: string): T {
  return { ...result, held: { appVersion, lastTry: now, tries: (result.held?.tries ?? 0) + 1 } };
}

/** D10, D52: the flags that only say a result's time was wrong or unreadable. */
const TIME_FLAGS: readonly string[] = ['future_clock', 'invalid_time'];

/**
 * D10: a result is never dropped because of its time. A server older than D10's change still
 * rejects a fast clock (`future_clock`) or an unreadable time: such a result is held like an
 * unreadable one (D101), not removed, and sent again later.
 */
export function refusedForTimeOnly(verdict: { status: string; flags: readonly string[] }): boolean {
  return (
    verdict.status === 'rejected' &&
    verdict.flags.length > 0 &&
    verdict.flags.every((f) => TIME_FLAGS.includes(f))
  );
}
