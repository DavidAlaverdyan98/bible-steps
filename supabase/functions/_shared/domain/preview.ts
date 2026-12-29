// GENERATED – do not edit. Copied from src/domain/preview.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { KEEP_SYNCED_DAYS } from './config.ts';
import { dailyTotals, dayRecords } from './dailyGoal.ts';
import { counted, type Forecastable } from './pace.ts';
import { ok, type Result } from './result.ts';
import { computeStreak, type DayRecord, type StreakError, type StreakState } from './streak.ts';
import { addDays, compareLocalDate, localDateFor, type LocalDate } from './time.ts';
import type { SessionResult } from './types.ts';

/* What the phone shows once it has an official snapshot (R29, D60): the server's numbers plus the
   results not sent yet, as a preview. The next sync corrects it. */

export type OfficialDay = {
  date: LocalDate;
  minutes: number;
  /** Accepted lessons and Practice sessions that day: 1 or more makes a streak day (D71). */
  sessions: number;
  goalMinutes: number;
  goalMet: boolean;
  protected: boolean;
};

/** The parts of the sync reply's `state` the preview needs (docs/architecture.md, "Sync API"). */
export type OfficialState = {
  today: LocalDate;
  todayMinutes?: number;
  streak: { current: number; longest: number };
  days: readonly OfficialDay[];
  courses: readonly { courseId: string; completedLessonIds: readonly string[] }[];
  /**
   * D96: every lesson done, in any course, also courses the user doesn't take (a lesson done from
   * a person's page). Missing from a server before D96.
   */
  completedLessonIds?: readonly string[];
};

type Unsent = Pick<SessionResult, 'localDate' | 'estMinutes' | 'sync'> & Forecastable;

/** D71: the unsent results the server will (probably) count; judged ones are in the snapshot. */
function countedUnsent<T extends Forecastable & Pick<SessionResult, 'sync'>>(
  results: readonly T[],
): T[] {
  return counted(results).filter(isUnsent);
}

/** Not yet judged by the server: saved on the phone (`local`) or waiting to be sent. */
export function isUnsent(r: Pick<SessionResult, 'sync'>): boolean {
  return r.sync === 'local' || r.sync === 'pending';
}

type Anchor = { serverTime: string; timeZone: string };

/** D2: use only elapsed phone time after the last reply. */
export function clockOffset(anchor?: Anchor | null, receivedAt?: string | null) {
  const shift = anchor && receivedAt ? Date.parse(anchor.serverTime) - Date.parse(receivedAt) : 0;
  return Number.isFinite(shift) ? shift : 0;
}

/** D60: align the preview with the account day without changing the stored result or payload. */
export function previewResult(
  r: SessionResult,
  anchor: Anchor | null,
  receivedAt: string | null,
): SessionResult {
  if (!anchor || !isUnsent(r)) return r;
  const finish = new Date(Date.parse(r.finishedAt) + clockOffset(anchor, receivedAt));
  if (!Number.isFinite(finish.getTime())) return r;
  const localDate = localDateFor(finish.toISOString(), anchor.timeZone);
  return localDate && localDate !== r.localDate ? { ...r, localDate } : r;
}

function unsentTotals(results: readonly Unsent[]): ReadonlyMap<LocalDate, number> {
  return dailyTotals(countedUnsent(results));
}

/** R8, R29: a day's minutes: the official ones plus the unsent results of that day. */
export function previewMinutes(
  official: OfficialState,
  results: readonly Unsent[],
  date: LocalDate,
): number {
  const day = official.days.find((x) => x.date === date);
  const minutes = date === official.today ? (official.todayMinutes ?? day?.minutes) : day?.minutes;
  return (minutes ?? 0) + (unsentTotals(results).get(date) ?? 0);
}

/**
 * R10, R29, D60, D71: the streak carries on from the official one. The server's `today` counts
 * already if it had an accepted session; if not, it is replayed with the unsent results (and its
 * protected date). Later days count when they have an unsent result; a day missed since the
 * snapshot ends the streak, as on the server. Unsent results from before the snapshot's day add no
 * streak day (the server corrects it).
 */
export function previewStreak(
  official: OfficialState,
  results: readonly Unsent[],
  today: LocalDate,
): Result<StreakState, StreakError> {
  const t0 = official.today;
  const { current, longest } = official.streak;
  const t0Day = official.days.find((x) => x.date === t0);
  const t0Counted = t0Day ? t0Day.sessions > 0 : (official.todayMinutes ?? 0) > 0;
  const lastStudied = t0Counted
    ? t0
    : (official.days.filter((x) => x.sessions > 0).at(-1)?.date ?? null);
  if (compareLocalDate(today, t0) < 0) {
    // The phone's clock is behind the server's: nothing to add.
    return ok({ current, longest, lastStreakDate: lastStudied });
  }
  const after = t0Counted ? t0 : addDays(t0, -1);
  const unsent = new Set(
    countedUnsent(results)
      .map((r) => r.localDate)
      .filter((x) => compareLocalDate(x, after) > 0),
  );
  const dates = new Set(unsent);
  if (compareLocalDate(t0, after) > 0) dates.add(t0);
  const records: DayRecord[] = [...dates].sort(compareLocalDate).map((date) => ({
    date,
    studied: unsent.has(date),
    protected: date === t0 ? (t0Day?.protected ?? false) : false,
  }));
  // The server's last protected date isn't in the snapshot: in the rare case of two time-zone
  // changes within 7 days, t0 may be protected here and not there; the next sync corrects it (D60).
  const replay = computeStreak(records, today, { start: { after, current, longest } });
  if (!replay.ok) return replay;
  return ok({ ...replay.value, lastStreakDate: replay.value.lastStreakDate ?? lastStudied });
}

/**
 * R21, D71: the day already counts for the streak: the server accepted a session that day, or a
 * result not judged yet was finished then. With no snapshot, any result the server didn't refuse.
 */
export function studiedOn(
  official: Pick<OfficialState, 'days'> | null,
  results: readonly (Pick<SessionResult, 'localDate' | 'sync'> & Forecastable)[],
  date: LocalDate,
): boolean {
  if ((official?.days.find((x) => x.date === date)?.sessions ?? 0) > 0) return true;
  const mine = official ? countedUnsent(results) : results;
  return dayRecords(mine).some((x) => x.date === date);
}

type Done = Pick<SessionResult, 'courseId' | 'lessonId'> & Partial<Pick<SessionResult, 'kind'>>;

/**
 * R4, D16, D96: a course's finished lessons: the server's lists plus those saved on the phone. A
 * lesson is done everywhere at once, so the server's list of every lesson done counts too; IDs of
 * other courses in it are harmless (callers match lesson IDs).
 */
export function doneLessonIds(
  official: Pick<OfficialState, 'courses' | 'completedLessonIds'> | null,
  results: readonly Done[],
  courseId: string,
): string[] {
  const fromServer = official?.courses.find((c) => c.courseId === courseId)?.completedLessonIds;
  const fromPhone = results.flatMap((r) =>
    r.kind !== 'practice' && r.courseId === courseId && r.lessonId ? [r.lessonId] : [],
  );
  const everywhere = official?.completedLessonIds ?? [];
  return [...new Set([...(fromServer ?? []), ...everywhere, ...fromPhone])];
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
