import { useMemo } from 'react';
import { create } from 'zustand';

import { getCourses } from '@/content/loader';

import { useSettings } from './settings';

/* Which course Home shows (R9). The user can switch for this session; the choice isn't saved. */

type CourseChoice = { courseId: string | null; choose: (courseId: string | null) => void };

/** The course picked in Home's switcher, until the app closes. */
export const useCourseChoice = create<CourseChoice>()((set) => ({
  courseId: null,
  choose: (courseId) => set({ courseId }),
}));

/** The active courses (R5, R6), oldest added first. */
export function useActiveCourseIds(): string[] {
  const courses = useSettings((s) => s.activeCourses);
  return useMemo(
    () =>
      courses
        .filter((c) => c.active)
        .sort((a, b) => a.addedAt.localeCompare(b.addedAt))
        .map((c) => c.courseId),
    [courses],
  );
}

/**
 * The course Home shows: the one picked in the switcher if still active, else the first active
 * one. Before any course was added, the first in the catalog (R1); with every course removed,
 * none (Home then points to the catalog).
 */
export function useCurrentCourseId(): string | null {
  const active = useActiveCourseIds();
  const chosen = useCourseChoice((s) => s.courseId);
  const anyAdded = useSettings((s) => s.activeCourses.length > 0);
  if (chosen !== null && active.includes(chosen)) return chosen;
  if (active[0] !== undefined) return active[0];
  if (anyAdded) return null;
  const courses = getCourses();
  return courses.ok ? (courses.value[0]?.id ?? null) : null;
}
