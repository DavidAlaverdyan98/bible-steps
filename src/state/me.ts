import { useMemo } from 'react';

import { env } from '@/config/env';
import { getCourses, getLessons } from '@/content/loader';
import { doneLessonIds, studiedOn } from '@/domain/preview.ts';
import { previewTotals, type LifetimeTotals } from '@/domain/totals.ts';
import { weekLamps, type WeekLamp } from '@/domain/week.ts';

import { useActiveCourseIds } from './course';
import { usePacks } from './packs';
import { useContentLanguage, useProgressDay, usePreviewResults, useStreak } from './selectors';
import { useServer } from './server';

/* What Me (S10) shows: all-time totals, this week's lamps and each course's progress. Like Home,
   the official snapshot plus results not sent yet, or this phone alone without an account. */

/** D86: `minutes` is null while signed in to a server that doesn't send totals yet. */
export type MeTotals = Omit<LifetimeTotals, 'minutes'> & { minutes: number | null };

export function useLifetimeTotals(): MeTotals {
  const results = usePreviewResults();
  const snapshot = useServer((s) => s.snapshot);
  const longest = useStreak().longest;
  return useMemo(() => {
    const known = new Set([
      ...(snapshot?.courses.flatMap((c) => c.completedLessonIds) ?? []),
      ...(snapshot?.completedLessonIds ?? []),
    ]);
    if (snapshot && !snapshot.totals) {
      // An older server (D86): lessons and best streak from what is known; minutes and the first
      // day need every official day, which only the server has, so they wait for it.
      const kept = results.filter((r) => r.sync !== 'rejected');
      const t = previewTotals(null, kept, known, longest);
      return { ...t, lessons: t.lessons + known.size, minutes: null, firstDay: null };
    }
    return previewTotals(snapshot?.totals ?? null, results, known, longest);
  }, [results, snapshot, longest]);
}

/** D87: this week, Monday to Sunday. */
export function useWeekLamps(): WeekLamp[] {
  const today = useProgressDay();
  const results = usePreviewResults();
  const snapshot = useServer((s) => s.snapshot);
  return useMemo(
    () => weekLamps(today, (date) => studiedOn(snapshot, results, date)),
    [today, results, snapshot],
  );
}

export type CourseProgress = { courseId: string; title: string; done: number; total: number };

/** R4, S10: each active course with the lessons finished out of those on this phone. */
export function useCourseProgress(): CourseProgress[] {
  const ids = useActiveCourseIds();
  const lang = useContentLanguage();
  const results = usePreviewResults();
  const snapshot = useServer((s) => s.snapshot);
  const packsRevision = usePacks((s) => s.revision);
  return useMemo(() => {
    void packsRevision; // a dependency only: getLessons reads the downloaded packs
    const courses = getCourses();
    return ids.flatMap((courseId) => {
      const course = courses.ok ? courses.value.find((c) => c.id === courseId) : undefined;
      const lessons = getLessons(courseId, lang, env.contentChannel);
      if (!course || !lessons.ok) return [];
      const done = new Set(doneLessonIds(snapshot, results, courseId));
      return [
        {
          courseId,
          title: course.title[lang],
          done: lessons.value.filter((l) => done.has(l.lesson.id)).length,
          total: lessons.value.length,
        },
      ];
    });
  }, [ids, lang, results, snapshot, packsRevision]);
}
