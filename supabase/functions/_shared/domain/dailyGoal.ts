// GENERATED – do not edit. Copied from src/domain/dailyGoal.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { DEFAULT_GOAL } from './config.ts';
import type { DayRecord } from './streak.ts';
import { compareLocalDate, type LocalDate } from './time.ts';
import type { SessionResult } from './types.ts';

/** A goal choice, from that day on (D1). */
export type GoalChange = { from: LocalDate; minutes: number };

type Minutes = Pick<SessionResult, 'localDate' | 'estMinutes'>;

/** Minutes per day: each result adds its estimated minutes (R8), repeats too (D9). */
export function dailyTotals(results: readonly Minutes[]): ReadonlyMap<LocalDate, number> {
  const totals = new Map<LocalDate, number>();
  for (const r of results) totals.set(r.localDate, (totals.get(r.localDate) ?? 0) + r.estMinutes);
  return totals;
}

/**
 * The goal that applied on a day (D1): the latest change made on or before it. Before the first
 * change, the earliest goal; with no history, the default (D40).
 */
export function goalFor(history: readonly GoalChange[], date: LocalDate): number {
  // Stable sort keeps the order of changes made on the same day: the last one wins.
  const sorted = [...history].sort((a, b) => compareLocalDate(a.from, b.from));
  const applied = sorted.filter((g) => compareLocalDate(g.from, date) <= 0).at(-1);
  return (applied ?? sorted[0])?.minutes ?? DEFAULT_GOAL;
}

export function goalMet(minutes: number, goal: number): boolean {
  return minutes >= goal;
}

/** One record per day with minutes, oldest first: was that day's own goal met? (R10) */
export function dayRecords(
  results: readonly Minutes[],
  history: readonly GoalChange[],
): DayRecord[] {
  return [...dailyTotals(results)]
    .sort(([a], [b]) => compareLocalDate(a, b))
    .map(([date, minutes]) => ({ date, goalMet: goalMet(minutes, goalFor(history, date)) }));
}

/** A `daily_activity` row: the official total of one day (R29, D1, D3). */
export type ActivityDay = DayRecord & {
  minutes: number;
  goalMinutes: number;
  protected: boolean;
};

/**
 * The server's day records, oldest first: minutes of accepted results on their stored date (D49),
 * the goal that applied that day (D1), and protected dates (D3), which get a record even with no
 * minutes so the streak replay sees them.
 */
export function dailyActivity(
  accepted: readonly { localDate: LocalDate; minutes: number }[],
  history: readonly GoalChange[],
  protectedDates: Iterable<LocalDate>,
): ActivityDay[] {
  const totals = new Map<LocalDate, number>();
  for (const r of accepted) totals.set(r.localDate, (totals.get(r.localDate) ?? 0) + r.minutes);
  const isProtected = new Set(protectedDates);
  const dates = [...new Set([...totals.keys(), ...isProtected])].sort(compareLocalDate);
  return dates.map((date) => {
    const minutes = totals.get(date) ?? 0;
    const goalMinutes = goalFor(history, date);
    return {
      date,
      minutes,
      goalMinutes,
      goalMet: goalMet(minutes, goalMinutes),
      protected: isProtected.has(date),
    };
  });
}
