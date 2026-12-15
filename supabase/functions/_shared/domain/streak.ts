// GENERATED – do not edit. Copied from src/domain/streak.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { PROTECTED_DATE_EVERY_DAYS } from './config.ts';
import { err, ok, type Result } from './result.ts';
import { dayNumber, type LocalDate } from './time.ts';

/* The streak as a replay of the days (R10, R11, D4, D71): a day counts when at least one lesson or
   Practice session was finished (and, on the server, accepted) that day. There are no grace days.
   Protected dates keep travel from breaking it (R13, D3, D50). The daily goal plays no part. */

/** One day: did it have a finished lesson or Practice? `protected` marks a time-zone change (D3). */
export type DayRecord = { date: LocalDate; studied: boolean; protected?: boolean };

export type StreakState = {
  current: number;
  longest: number;
  /** The last day that counted, or null if none did. */
  lastStreakDate: LocalDate | null;
};

export type StreakError = { kind: 'duplicate_date'; date: LocalDate };

/**
 * A known state at the end of `after`, to carry on from (D60: the phone continues the server's
 * streak). Records on or before `after` are then ignored.
 */
export type StreakStart = { after: LocalDate; current: number; longest: number };

/**
 * Replays every calendar day from the first studied day to `today`:
 * - studied: the streak grows by 1 (R10);
 * - today, not studied yet: nothing (today is never missed before it has ended);
 * - a protected date, not studied: nothing (D3), at most one per 7 days (D50);
 * - any other day: the streak goes back to 0 (R11).
 * Days after `today` are ignored. Two records for one date are an error.
 */
export function computeStreak(
  days: readonly DayRecord[],
  today: LocalDate,
  opts: { start?: StreakStart } = {},
): Result<StreakState, StreakError> {
  const seen = new Set<LocalDate>();
  for (const day of days) {
    if (seen.has(day.date)) return err({ kind: 'duplicate_date', date: day.date });
    seen.add(day.date);
  }

  // Work on day numbers: one date parse per record keeps 2,000 days well under 5 ms (D4).
  const todayN = dayNumber(today);
  const start = opts.start;
  const startN = start ? dayNumber(start.after) : null;
  const sorted = days
    .map((day) => ({ day, n: dayNumber(day.date) }))
    .filter((x) => x.n <= todayN && (startN === null || x.n > startN));
  // Day records usually arrive oldest first (dailyActivity); sort only when they don't.
  if (sorted.some((x, i) => i > 0 && x.n < (sorted[i - 1]?.n ?? x.n))) {
    sorted.sort((a, b) => a.n - b.n);
  }
  // From a known state every later day counts; from nothing, the first studied day starts it.
  const first = start ? 0 : sorted.findIndex((x) => x.day.studied);

  const state: StreakState = {
    current: start?.current ?? 0,
    longest: start?.longest ?? 0,
    lastStreakDate: null,
  };
  if (first === -1) return ok(state);

  // Only recorded days are visited; a gap between them holds at least one missed day.
  let lastProtected: number | null = null;
  let previous: number | null = startN;
  for (const { day, n } of sorted.slice(first)) {
    if (previous !== null && n - previous > 1) state.current = 0;
    previous = n;

    if (day.studied) {
      state.current += 1;
      state.longest = Math.max(state.longest, state.current);
      state.lastStreakDate = day.date;
    } else if (n === todayN) {
      // Not over yet.
    } else if (
      day.protected === true &&
      state.current > 0 && // with no streak there is nothing to protect (D50)
      (lastProtected === null || n - lastProtected >= PROTECTED_DATE_EVERY_DAYS)
    ) {
      lastProtected = n;
    } else {
      state.current = 0;
    }
  }
  // Days after the last record, up to yesterday (today is never missed).
  if (previous !== null && todayN - previous > 1) state.current = 0;
  return ok(state);
}
