import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { env } from '@/config/env';
import { getLessons, type LessonEntry } from '@/content/loader';
import { dailyTotals, dayRecords, goalFor, goalMet } from '@/domain/dailyGoal.ts';
import { computeStreak, type StreakState } from '@/domain/streak.ts';
import { lessonStates, type LessonState } from '@/domain/unlock.ts';
import type { Lang } from '@/domain/types.ts';
import { useToday } from '@/lib/clock';
import { log } from '@/lib/log';

import { useProgress } from './progress';
import { useSettings } from './settings';

/* What Home shows, computed from saved results with the src/domain rules (D31). Each hook reads
   whole store slices that only change when something is saved, then derives with useMemo. */

/** R8: minutes counted today. */
export function useTodayMinutes(): number {
  const today = useToday();
  const results = useProgress((s) => s.results);
  return useMemo(() => dailyTotals(results).get(today) ?? 0, [results, today]);
}

/** R10: today's goal is met (the goal that applies today, D1). */
export function useGoalMet(): boolean {
  const today = useToday();
  const minutes = useTodayMinutes();
  const history = useSettings((s) => s.goalHistory);
  return goalMet(minutes, goalFor(history, today));
}

/** D1, D40: the goal that applies today, in minutes. */
export function useTodayGoal(): number {
  const today = useToday();
  const history = useSettings((s) => s.goalHistory);
  return goalFor(history, today);
}

/** R10: the streak as of today. */
export function useStreak(): StreakState {
  const today = useToday();
  const results = useProgress((s) => s.results);
  const history = useSettings((s) => s.goalHistory);
  return useMemo(() => {
    // dayRecords gives one record per day, so the duplicate-date error can't happen here.
    const r = computeStreak(dayRecords(results, history), today, { graceDays: false });
    if (r.ok) return r.value;
    log.warn(`Streak not computed: ${r.error.kind}`);
    return { current: 0, longest: 0, lastGoalDate: null, graceDays: 0, graceUsedOn: [] };
  }, [results, history, today]);
}

/** The language lessons are shown in: the app's language (R1). */
export function useContentLanguage(): Lang {
  const { i18n } = useTranslation();
  return i18n.language === 'hy' ? 'hy' : 'en';
}

export type LessonWithState = { entry: LessonEntry; state: LessonState };

/** R4, D16, D41: a course's lessons in order, each done, current or locked; none for null. */
export function useLessonStates(courseId: string | null): LessonWithState[] {
  const lang = useContentLanguage();
  const results = useProgress((s) => s.results);
  const entries = useMemo(() => {
    if (courseId === null) return [];
    const r = getLessons(courseId, lang, env.contentChannel);
    if (!r.ok) {
      log.warn(`No lessons for ${courseId}: ${r.error.kind}`);
      return [];
    }
    return r.value;
  }, [courseId, lang]);
  return useMemo(() => {
    const done = results.flatMap((r) =>
      r.kind === 'lesson' && r.courseId === courseId && r.lessonId ? [r.lessonId] : [],
    );
    const states = new Map(
      lessonStates(
        entries.map((e) => e.lesson.id),
        done,
      ).map((s) => [s.id, s.state]),
    );
    return entries.map((entry) => ({ entry, state: states.get(entry.lesson.id) ?? 'locked' }));
  }, [entries, results, courseId]);
}

/** R4, D41: the lesson "Continue" opens, or null when the course is finished. */
export function useNextLesson(courseId: string): LessonEntry | null {
  const lessons = useLessonStates(courseId);
  return lessons.find((l) => l.state === 'current')?.entry ?? null;
}
