// GENERATED – do not edit. Copied from src/domain/unlock.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { REPLACED_LESSON_IDS } from './retiredLessons.ts';

/* Lessons unlock in order within a course (R4, D16, D96; D96 replaces D41).
   A lesson is open if it is done, if every lesson before it is done, or if it is at or before the
   course's "kept open up to" mark (`course_enrollment.current_lesson_id`), which never moves back.
   A lesson finished from a person's page (D96) is done, but opens nothing on the road after it. */

export type LessonState = 'done' | 'current' | 'locked';

/** The first lesson not done; the length of the course when every lesson is done. */
function frontIndex(orderedIds: readonly string[], completed: ReadonlySet<string>): number {
  const i = orderedIds.findIndex((id) => !completed.has(id));
  return i === -1 ? orderedIds.length : i;
}

/**
 * D96: where the stored mark sits in `orderedIds`, or -1 when it counts for nothing: a lesson not
 * in the course (removed), or an old mark among the 50 replaced lessons (D94) whose lesson before
 * it isn't done. An old mark was set by progress that was retired, so it must not open the new
 * lessons that reuse those IDs.
 */
export function markIndex(
  orderedIds: readonly string[],
  completed: ReadonlySet<string>,
  mark: string | null,
): number {
  if (mark === null) return -1;
  const i = orderedIds.indexOf(mark);
  if (i <= 0) return i;
  const before = orderedIds[i - 1];
  if (REPLACED_LESSON_IDS.has(mark) && before !== undefined && !completed.has(before)) return -1;
  return i;
}

/**
 * `orderedIds` is the course's lessons sorted by (level, position). Done lessons are "done";
 * open lessons not done yet are "current"; the rest are "locked". `mark` is the course's stored
 * mark, or null when there is none (no account, or a course never taken, D47).
 */
export function lessonStates(
  orderedIds: readonly string[],
  completedIds: Iterable<string>,
  mark: string | null = null,
): { id: string; state: LessonState }[] {
  const completed = new Set(completedIds);
  const lastOpen = Math.max(
    frontIndex(orderedIds, completed),
    markIndex(orderedIds, completed, mark),
  );
  return orderedIds.map((id, i) => ({
    id,
    state: completed.has(id) ? 'done' : i <= lastOpen ? 'current' : 'locked',
  }));
}

/**
 * The lesson "Continue" opens: the first current one, or null when every lesson is done. After a
 * lesson is inserted before the mark, that is the inserted lesson.
 */
export function nextLessonId(
  orderedIds: readonly string[],
  completedIds: Iterable<string>,
  mark: string | null = null,
): string | null {
  return (
    lessonStates(orderedIds, completedIds, mark).find((s) => s.state === 'current')?.id ?? null
  );
}

/**
 * D96: the mark to store: the later of the stored mark (if it counts) and the first lesson not
 * done (the last lesson when all are done). It never moves back, and lessons done from a person's
 * page never move it past a lesson that isn't done. Null for an empty course.
 */
export function nextMark(
  orderedIds: readonly string[],
  completedIds: Iterable<string>,
  mark: string | null = null,
): string | null {
  const completed = new Set(completedIds);
  const front = Math.min(frontIndex(orderedIds, completed), orderedIds.length - 1);
  return orderedIds[Math.max(front, markIndex(orderedIds, completed, mark))] ?? null;
}
