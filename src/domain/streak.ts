import { compareLocalDate, diffDays, type LocalDate } from './time.ts';

/* The streak as a replay of the days (R10, D4). Grace days and protected dates arrive in Step 2;
   the shape is already the final one. */

export type DayRecord = { date: LocalDate; goalMet: boolean; protected?: boolean };

export type StreakState = {
  current: number;
  longest: number;
  lastGoalDate: LocalDate | null;
  /** Always 0 and [] in Step 1. */
  graceDays: number;
  graceUsedOn: LocalDate[];
};

/**
 * A day counts when its goal was met. Today never breaks the streak before it has ended; any
 * earlier day without its goal sets the streak to 0. Days after `today` are ignored.
 */
export function computeStreak(
  days: readonly DayRecord[],
  today: LocalDate,
  _opts: { graceDays: false },
): StreakState {
  const metDates = [
    ...new Set(
      days.filter((d) => d.goalMet && compareLocalDate(d.date, today) <= 0).map((d) => d.date),
    ),
  ].sort(compareLocalDate);

  let longest = 0;
  let run = 0;
  let previous: LocalDate | null = null;
  for (const date of metDates) {
    run = previous !== null && diffDays(previous, date) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }

  const lastGoalDate = metDates.at(-1) ?? null;
  // The run that ends today, or yesterday when today's goal isn't met yet.
  const alive = lastGoalDate !== null && diffDays(lastGoalDate, today) <= 1;
  const current = alive ? run : 0;

  return { current, longest, lastGoalDate, graceDays: 0, graceUsedOn: [] };
}
