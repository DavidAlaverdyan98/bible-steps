// GENERATED – do not edit. Copied from src/domain/totals.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { isUnsent } from './preview.ts';
import { compareLocalDate, type LocalDate } from './time.ts';
import type { SessionResult } from './types.ts';

/** D86: what Me shows for all time: lessons finished, minutes, best streak and the first day. */
export type LifetimeTotals = {
  /** Different lessons finished (a repeat doesn't count again). */
  lessons: number;
  /** Official minutes of every day (R8). */
  minutes: number;
  /** The longest streak ever (R10, D71). */
  bestStreak: number;
  /** The first day with a finished lesson or Practice; null before any. */
  firstDay: LocalDate | null;
};

type Day = { date: LocalDate; minutes: number; sessions: number };

function earliest(a: LocalDate | null, b: LocalDate | null): LocalDate | null {
  if (a === null) return b;
  if (b === null) return a;
  return compareLocalDate(a, b) <= 0 ? a : b;
}

/**
 * D86, R29: the server's totals, from every official day (not only the recent ones it sends) and
 * every finished lesson.
 */
export function lifetimeTotals(
  days: readonly Day[],
  completedLessonIds: Iterable<string>,
  longestStreak: number,
): LifetimeTotals {
  let firstDay: LocalDate | null = null;
  let minutes = 0;
  for (const day of days) {
    minutes += day.minutes;
    if (day.sessions > 0) firstDay = earliest(firstDay, day.date);
  }
  return {
    lessons: new Set(completedLessonIds).size,
    minutes,
    bestStreak: longestStreak,
    firstDay,
  };
}

type Result = Pick<SessionResult, 'kind' | 'lessonId' | 'localDate' | 'estMinutes' | 'sync'>;

/**
 * D86, R29: the phone's preview: the official totals plus results not judged yet. Without an
 * account (`official` null), every result on the phone. `knownLessonIds` are the lessons the
 * server already counts; `longestStreak` is the phone's streak preview.
 */
export function previewTotals(
  official: LifetimeTotals | null,
  results: readonly Result[],
  knownLessonIds: ReadonlySet<string>,
  longestStreak: number,
): LifetimeTotals {
  const extra = official ? results.filter(isUnsent) : results;
  const lessons = new Set<string>();
  let minutes = official?.minutes ?? 0;
  let firstDay = official?.firstDay ?? null;
  for (const r of extra) {
    minutes += r.estMinutes;
    firstDay = earliest(firstDay, r.localDate);
    if (r.kind === 'lesson' && r.lessonId !== null && !knownLessonIds.has(r.lessonId)) {
      lessons.add(r.lessonId);
    }
  }
  return {
    lessons: (official?.lessons ?? 0) + lessons.size,
    minutes,
    bestStreak: Math.max(official?.bestStreak ?? 0, longestStreak),
    firstDay,
  };
}
