// GENERATED – do not edit. Copied from src/domain/preview.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { KEEP_SYNCED_DAYS } from './config.ts';
import { dailyTotals, goalFor, goalMet, type GoalChange } from './dailyGoal.ts';
import { ok, type Result } from './result.ts';
import { computeStreak, type DayRecord, type StreakError, type StreakState } from './streak.ts';
import { addDays, compareLocalDate, type LocalDate } from './time.ts';
import type { SessionResult } from './types.ts';

/* What the phone shows once it has an official snapshot (R29, D60): the server's numbers plus the
   results not sent yet, as a preview. The next sync corrects it. */

export type OfficialDay = {
  date: LocalDate;
  minutes: number;
  goalMinutes: number;
  goalMet: boolean;
  protected: boolean;
};

/** The parts of the sync reply's `state` the preview needs (docs/architecture.md, "Sync API"). */
export type OfficialState = {
  today: LocalDate;
  streak: { current: number; longest: number; graceDays: number };
  days: readonly OfficialDay[];
  courses: readonly { courseId: string; completedLessonIds: readonly string[] }[];
};

type Unsent = Pick<SessionResult, 'localDate' | 'estMinutes' | 'sync'>;

/** Not yet judged by the server: saved on the phone (`local`) or waiting to be sent. */
export function isUnsent(r: Pick<SessionResult, 'sync'>): boolean {
  return r.sync === 'local' || r.sync === 'pending';
}

function unsentTotals(results: readonly Unsent[]): ReadonlyMap<LocalDate, number> {
  return dailyTotals(results.filter(isUnsent));
}

/** R8, R29: a day's minutes: the official ones plus the unsent results of that day. */
export function previewMinutes(
  official: OfficialState,
  results: readonly Unsent[],
  date: LocalDate,
): number {
  const day = official.days.find((x) => x.date === date);
  return (day?.minutes ?? 0) + (unsentTotals(results).get(date) ?? 0);
}

/**
 * R10, R29, D60: the streak carries on from the official one. The server's `today` counts already
 * if its goal was met; if not, it is replayed with the unsent minutes. Later days come from the
 * unsent results and the goal history; days missed since the snapshot use grace days or end the
 * streak, as on the server. Unsent results from before the snapshot's day add no streak day (the
 * server corrects it).
 */
export function previewStreak(
  official: OfficialState,
  results: readonly Unsent[],
  today: LocalDate,
  history: readonly GoalChange[],
): Result<StreakState, StreakError> {
  const t0 = official.today;
  const lastMet = official.days.filter((x) => x.goalMet).at(-1)?.date ?? null;
  if (compareLocalDate(today, t0) < 0) {
    // The phone's clock is behind the server's: nothing to add.
    return ok({ ...official.streak, lastGoalDate: lastMet, graceUsedOn: [] });
  }
  const t0Day = official.days.find((x) => x.date === t0);
  const after = t0Day?.goalMet ? t0 : addDays(t0, -1);
  const totals = unsentTotals(results);
  const dates = new Set<LocalDate>(
    [...totals.keys()].filter((x) => compareLocalDate(x, after) > 0),
  );
  if (compareLocalDate(t0, after) > 0) dates.add(t0);
  const records: DayRecord[] = [...dates].sort(compareLocalDate).map((date) => {
    const officialDay = date === t0 ? t0Day : undefined;
    const minutes = (officialDay?.minutes ?? 0) + (totals.get(date) ?? 0);
    const goal = officialDay?.goalMinutes ?? goalFor(history, date);
    return { date, goalMet: goalMet(minutes, goal), protected: officialDay?.protected ?? false };
  });
  const replay = computeStreak(records, today, {
    graceDays: true,
    start: { after, ...official.streak },
  });
  if (!replay.ok) return replay;
  return ok({ ...replay.value, lastGoalDate: replay.value.lastGoalDate ?? lastMet });
}

type Done = Pick<SessionResult, 'courseId' | 'lessonId'> & Partial<Pick<SessionResult, 'kind'>>;

/** R4, D16: a course's finished lessons: the server's list plus those saved on the phone. */
export function doneLessonIds(
  official: Pick<OfficialState, 'courses'> | null,
  results: readonly Done[],
  courseId: string,
): string[] {
  const fromServer = official?.courses.find((c) => c.courseId === courseId)?.completedLessonIds;
  const fromPhone = results.flatMap((r) =>
    r.kind !== 'practice' && r.courseId === courseId && r.lessonId ? [r.lessonId] : [],
  );
  return [...new Set([...(fromServer ?? []), ...fromPhone])];
}

const DAY_MS = 86_400_000;

/**
 * D60: the phone keeps synced results for 60 days (the server has them all); a result not judged
 * yet is never dropped, however old (D12: the server decides).
 */
export function keepResult(r: Pick<SessionResult, 'sync' | 'finishedAt'>, now: Date): boolean {
  if (isUnsent(r)) return true;
  return Date.parse(r.finishedAt) >= now.getTime() - KEEP_SYNCED_DAYS * DAY_MS;
}
