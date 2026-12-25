// GENERATED – do not edit. Copied from src/domain/pace.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import {
  LESSON_SECONDS_PER_EXERCISE,
  MAX_LESSONS_PER_HOUR,
  MAX_PRACTICE_PER_HOUR,
  PRACTICE_SECONDS_PER_ITEM,
} from './config.ts';
import type { SessionResult } from './types.ts';

/* The minimum time (R30, D10), used by the server's check and by the phone, and the phone's
   forecast of which unsent results the server won't count (D71): the preview never shows a streak
   day, minutes or a celebration the next sync would take back. */

type Kind = SessionResult['kind'];

/** R30, D10: the least time, in seconds, a lesson (per distinct exercise) or Practice (per item) takes. */
export function minSeconds(kind: Kind, exerciseCount: number): number {
  return (
    (kind === 'lesson' ? LESSON_SECONDS_PER_EXERCISE : PRACTICE_SECONDS_PER_ITEM) * exerciseCount
  );
}

type Timed = Pick<SessionResult, 'kind' | 'startedAt' | 'finishedAt' | 'exerciseCount'>;

/** R30, D10: finished faster than `minSeconds`. Unreadable times are not (the server rejects them, D52). */
export function tooFast(r: Timed): boolean {
  const ms = Date.parse(r.finishedAt) - Date.parse(r.startedAt);
  return ms < minSeconds(r.kind, r.exerciseCount) * 1000;
}

/** Why the phone expects the server not to count a result. */
export type PhoneFlag = 'too_fast' | 'rate_limit';

/** Results as the forecast reads them. Test shapes may leave the times out: those aren't checked. */
export type Forecastable = Partial<Timed> & Partial<Pick<SessionResult, 'sync'>>;

const HOUR_MS = 3_600_000;

function timed(r: Forecastable): Timed | null {
  const { kind, startedAt, finishedAt, exerciseCount } = r;
  if (kind === undefined || startedAt === undefined || finishedAt === undefined) return null;
  if (exerciseCount === undefined) return null;
  return { kind, startedAt, finishedAt, exerciseCount };
}

/**
 * D71: what the server will (probably) say about each unsent result, as the server judges a batch
 * (D48, D51): oldest first, too fast, and at most 10 counted lessons (or Practice sessions) in the
 * hour up to each one, counting those already accepted. A result the server judged keeps its
 * verdict. The server also sees other phones' results and the 48-hour window (D12): the next sync
 * still decides.
 */
export function forecast<T extends Forecastable>(results: readonly T[]): Map<T, PhoneFlag[]> {
  const out = new Map<T, PhoneFlag[]>();
  const time = (r: T) => {
    const t = r.finishedAt === undefined ? NaN : Date.parse(r.finishedAt);
    return Number.isFinite(t) ? t : Infinity;
  };
  // Stable: equal finish times keep their order, as on the server.
  const ordered = [...results].sort((a, b) =>
    time(a) === time(b) ? 0 : time(a) < time(b) ? -1 : 1,
  );
  const countedAt: Record<Kind, number[]> = { lesson: [], practice: [] };
  for (const r of ordered) {
    const t = timed(r);
    if (r.sync === 'progress_only' || r.sync === 'rejected') {
      out.set(r, []);
      continue;
    }
    if (r.sync === 'accepted' || t === null) {
      if (t !== null) countedAt[t.kind].push(time(r));
      out.set(r, []);
      continue;
    }
    const finished = time(r);
    const flags: PhoneFlag[] = [];
    if (tooFast(t)) flags.push('too_fast');
    const perHour = t.kind === 'lesson' ? MAX_LESSONS_PER_HOUR : MAX_PRACTICE_PER_HOUR;
    const inLastHour = countedAt[t.kind].filter(
      (x) => x <= finished && finished - x <= HOUR_MS,
    ).length;
    if (inLastHour >= perHour) flags.push('rate_limit');
    if (flags.length === 0) countedAt[t.kind].push(finished);
    out.set(r, flags);
  }
  return out;
}

/** D71: whether the server counts (or will count) a result for minutes and the streak. */
function counts(r: Forecastable, flags: readonly PhoneFlag[] | undefined): boolean {
  return r.sync !== 'progress_only' && r.sync !== 'rejected' && (flags?.length ?? 0) === 0;
}

/** D71: the results that count for minutes and streak days: accepted, or unsent and expected to be. */
export function counted<T extends Forecastable>(results: readonly T[]): T[] {
  const flags = forecast(results);
  return results.filter((r) => counts(r, flags.get(r)));
}
