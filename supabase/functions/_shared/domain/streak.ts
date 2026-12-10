// GENERATED – do not edit. Copied from src/domain/streak.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { GRACE_EARN_EVERY, MAX_GRACE_DAYS, PROTECTED_DATE_EVERY_DAYS } from './config.ts';
import { err, ok, type Result } from './result.ts';
import { dayNumber, fromDayNumber, type LocalDate } from './time.ts';

/* The streak as a replay of the days (R10, D4). The server replays with grace days and protected
   dates (R11–R13, D3, D5, D6, D50); the phone before sign-in replays without them (Step 1). */

export type DayRecord = { date: LocalDate; goalMet: boolean; protected?: boolean };

export type StreakState = {
  current: number;
  longest: number;
  lastGoalDate: LocalDate | null;
  /** Grace days held now (0 without grace days). */
  graceDays: number;
  /** Missed days a grace day covered, oldest first. */
  graceUsedOn: LocalDate[];
};

export type StreakError = { kind: 'duplicate_date'; date: LocalDate };

/**
 * A known state at the end of `after`, to carry on from (D60: the phone continues the server's
 * streak). Records on or before `after` are then ignored.
 */
export type StreakStart = { after: LocalDate; current: number; longest: number; graceDays: number };

/**
 * Replays every calendar day from the first goal-met day to `today`:
 * - goal met: the streak grows; at each multiple of 7 a grace day is earned, up to 2 (D6);
 * - today, not met yet: nothing (D5: today is never missed before it has ended);
 * - a protected date, not met: nothing (D3), at most one per 7 days (D50);
 * - any other day: a grace day covers it, keeping the streak without growing it (D5);
 *   with none left (or without grace days) the streak goes back to 0 (R11).
 * Days after `today` are ignored. Two records for one date are an error.
 */
export function computeStreak(
  days: readonly DayRecord[],
  today: LocalDate,
  opts: { graceDays: boolean; start?: StreakStart },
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
  // From a known state every later day counts; from nothing, the first goal-met day starts it.
  const firstMet = start ? 0 : sorted.findIndex((x) => x.day.goalMet);

  const state: StreakState = {
    current: start?.current ?? 0,
    longest: start?.longest ?? 0,
    lastGoalDate: null,
    graceDays: start?.graceDays ?? 0,
    graceUsedOn: [],
  };
  if (firstMet === -1) return ok(state);

  /** Days `from` … `to` (inclusive, before today) are missed. */
  const missRun = (from: number, to: number) => {
    for (let n = from; n <= to; n++) {
      if (state.graceDays > 0 && state.current > 0) {
        state.graceDays -= 1;
        state.graceUsedOn.push(fromDayNumber(n));
      } else {
        state.current = 0;
        return; // The rest of the run can't change anything more.
      }
    }
  };

  // Only recorded days are visited; the gaps between them are runs of missed days.
  let lastProtected: number | null = null;
  let previous: number | null = startN;
  for (const { day, n } of sorted.slice(firstMet)) {
    if (previous !== null) missRun(previous + 1, n - 1);
    previous = n;

    if (day.goalMet) {
      state.current += 1;
      state.longest = Math.max(state.longest, state.current);
      state.lastGoalDate = day.date;
      if (opts.graceDays && state.current % GRACE_EARN_EVERY === 0) {
        state.graceDays = Math.min(MAX_GRACE_DAYS, state.graceDays + 1);
      }
    } else if (n === todayN) {
      // Not over yet.
    } else if (
      opts.graceDays &&
      day.protected === true &&
      state.current > 0 && // with no streak there is nothing to protect (D50)
      (lastProtected === null || n - lastProtected >= PROTECTED_DATE_EVERY_DAYS)
    ) {
      lastProtected = n;
    } else {
      missRun(n, n);
    }
  }
  // Days after the last record, up to yesterday (today is never missed).
  if (previous !== null) missRun(previous + 1, todayN - 1);
  return ok(state);
}

/**
 * R11, D36: a grace day covered a missed day and no goal has been met since. The hero's flame then
 * keeps its size but burns a little dimmer, until the next goal met.
 */
export function graceDayShowing(state: StreakState): boolean {
  const lastCovered = state.graceUsedOn.at(-1);
  if (lastCovered === undefined || state.current === 0) return false;
  return state.lastGoalDate === null || lastCovered > state.lastGoalDate;
}
