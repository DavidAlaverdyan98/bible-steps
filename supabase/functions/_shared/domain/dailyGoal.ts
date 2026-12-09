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

/** An active course and when it was (last) added, an ISO instant (D14). */
export type GoalCourse = { readonly courseId: string; readonly addedAt: string };

/** The most recently added course; on equal dates, the later one in the list. */
function newest(courses: readonly GoalCourse[]): GoalCourse | undefined {
  return courses.reduce<GoalCourse | undefined>(
    (best, c) => (best === undefined || c.addedAt >= best.addedAt ? c : best),
    undefined,
  );
}

/**
 * R7, D14: the goal shared by the active courses, in whole minutes: an even split, the remainder to
 * the most recently added course. A suggestion only; the streak uses the overall total (R10).
 */
export function splitGoal(
  goalMinutes: number,
  activeCourses: readonly GoalCourse[],
): ReadonlyMap<string, number> {
  const split = new Map<string, number>();
  if (activeCourses.length === 0) return split;
  const each = Math.floor(goalMinutes / activeCourses.length);
  for (const c of activeCourses) split.set(c.courseId, each);
  const last = newest(activeCourses);
  if (last) split.set(last.courseId, each + (goalMinutes - each * activeCourses.length));
  return split;
}

/**
 * R9, D14: the course to suggest next: the least minutes today; on a tie, the most recently added.
 * Null without active courses.
 */
export function suggestCourse(
  activeCourses: readonly GoalCourse[],
  todayByCourse: ReadonlyMap<string, number>,
): string | null {
  const today = (c: GoalCourse) => todayByCourse.get(c.courseId) ?? 0;
  const least = Math.min(...activeCourses.map(today));
  return newest(activeCourses.filter((c) => today(c) === least))?.courseId ?? null;
}

/** R9: the minutes of one day per course. */
export function minutesByCourse(
  results: readonly (Minutes & Pick<SessionResult, 'courseId'>)[],
  date: LocalDate,
): ReadonlyMap<string, number> {
  const totals = new Map<string, number>();
  for (const r of results) {
    if (r.localDate !== date) continue;
    totals.set(r.courseId, (totals.get(r.courseId) ?? 0) + r.estMinutes);
  }
  return totals;
}
