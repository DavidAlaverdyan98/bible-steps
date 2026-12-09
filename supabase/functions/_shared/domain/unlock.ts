// GENERATED – do not edit. Copied from src/domain/unlock.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* Lessons unlock in order within a course (R4, D16, D41). */

export type LessonState = 'done' | 'current' | 'locked';

/**
 * `orderedIds` is the course's lessons sorted by (level, position). Everything up to the lesson
 * after the highest finished one is unlocked; unlocked lessons not yet finished are "current".
 */
export function lessonStates(
  orderedIds: readonly string[],
  completedIds: Iterable<string>,
): { id: string; state: LessonState }[] {
  const completed = new Set(completedIds);
  const highestDone = orderedIds.reduce((max, id, i) => (completed.has(id) ? i : max), -1);
  return orderedIds.map((id, i) => ({
    id,
    state: completed.has(id) ? 'done' : i <= highestDone + 1 ? 'current' : 'locked',
  }));
}

/** The lesson "Continue" opens: the first current one, or null when every lesson is done. */
export function nextLessonId(
  orderedIds: readonly string[],
  completedIds: Iterable<string>,
): string | null {
  return lessonStates(orderedIds, completedIds).find((s) => s.state === 'current')?.id ?? null;
}

/**
 * What `course_enrollment.current_lesson_id` stores (D16): the highest unlocked lesson, i.e. the
 * one after the highest finished one, or the last lesson when the last is done. Null for an empty
 * course.
 */
export function highestUnlockedId(
  orderedIds: readonly string[],
  completedIds: Iterable<string>,
): string | null {
  const states = lessonStates(orderedIds, completedIds);
  const lastOpen = states.findLastIndex((s) => s.state !== 'locked');
  return states[lastOpen]?.id ?? null;
}
