import { useMemo } from 'react';

import { getCourses } from '@/content/loader';
import { splitGoal, suggestCourse } from '@/domain/dailyGoal.ts';
import type { Enrollment } from '@/domain/enrollment.ts';

import { useTodayByCourse, useTodayGoal } from './selectors';
import { useSettings } from './settings';

/* Which course Home shows (R9, D106). The app suggests one; a course the user opens from Courses or
   picks in Home's switcher stays on Home, also after a restart (saved on this phone). */

/** D106: show this course on Home from now on (Courses, the switcher, a finished level). */
export function chooseHomeCourse(courseId: string | null): void {
  useSettings.getState().setHomeCourse(courseId);
}

/** The active courses (R5, R6), oldest added first. */
function useActiveCourses(): Enrollment[] {
  const courses = useSettings((s) => s.activeCourses);
  return useMemo(
    () => courses.filter((c) => c.active).sort((a, b) => a.addedAt.localeCompare(b.addedAt)),
    [courses],
  );
}

/** R9, D14: the course with the least progress today; ties to the most recently added. */
export function useSuggestedCourseId(): string | null {
  const active = useActiveCourses();
  const today = useTodayByCourse();
  return useMemo(() => suggestCourse(active, today), [active, today]);
}

/** The active course IDs, the suggested one first (S04's switcher). */
export function useActiveCourseIds(): string[] {
  const active = useActiveCourses();
  const suggested = useSuggestedCourseId();
  return useMemo(
    () =>
      active
        .map((c) => c.courseId)
        .sort((a, b) => Number(b === suggested) - Number(a === suggested)),
    [active, suggested],
  );
}

/** R7, D14: about how many minutes of today's goal fall to each active course. */
export function useGoalSplit(): ReadonlyMap<string, number> {
  const active = useActiveCourses();
  const goal = useTodayGoal();
  return useMemo(() => splitGoal(goal, active), [goal, active]);
}

/**
 * The course Home shows: the one last chosen (D106) if still active, else the suggested one (R9).
 * Before any course was added, the first in the catalog (R1, D106: Simple Bible); with every course
 * removed, none (Home then points to the catalog).
 */
export function useCurrentCourseId(): string | null {
  const active = useActiveCourses();
  const suggested = useSuggestedCourseId();
  const chosen = useSettings((s) => s.homeCourseId);
  const anyAdded = useSettings((s) => s.activeCourses.length > 0);
  if (chosen !== null && active.some((c) => c.courseId === chosen)) return chosen;
  if (suggested !== null) return suggested;
  if (anyAdded) return null;
  const courses = getCourses();
  return courses.ok ? (courses.value[0]?.id ?? null) : null;
}
