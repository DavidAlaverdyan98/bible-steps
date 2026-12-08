import { getCourses } from '@/content/loader';

import { useSettings } from './settings';

/** The course Home shows: the first active one, else the first in the catalog (R1, R4). */
export function useCurrentCourseId(): string {
  const chosen = useSettings((s) => s.activeCourses.find((c) => c.active)?.courseId);
  if (chosen) return chosen;
  const courses = getCourses();
  return courses.ok ? (courses.value[0]?.id ?? '') : '';
}
