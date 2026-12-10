import { practiceCourse, practiceMinutes, type ReviewItem } from '@/domain/review.ts';
import type { Exercise, Lang, SessionLesson } from '@/domain/types.ts';

/* Which due items one Practice session asks (R19, D8, D64). */

export type PracticePlan = {
  /** The session's exercises, weakest first, as one lesson the player can play. */
  lesson: SessionLesson;
  /** D64: the course the result is saved under. */
  courseId: string;
  /** R20: how many items are due today (the header's number), not the queue's total. */
  dueToday: number;
};

export const PRACTICE_SESSION_ID = 'practice';

/**
 * Takes up to `size` due items, in order, whose exercise this phone can show. An item it can't
 * find (its lesson isn't here, e.g. not downloaded yet) is skipped and stays due. Null when there
 * is nothing to ask.
 */
export function planPractice(
  due: readonly ReviewItem[],
  size: number,
  lang: Lang,
  findExercise: (item: ReviewItem) => Exercise | null,
): PracticePlan | null {
  const picked: { item: ReviewItem; exercise: Exercise }[] = [];
  for (const item of due) {
    if (picked.length >= size) break;
    const exercise = findExercise(item);
    if (exercise) picked.push({ item, exercise });
  }
  const courseId = practiceCourse(picked.map((p) => p.item));
  if (courseId === null) return null;
  return {
    lesson: {
      id: PRACTICE_SESSION_ID,
      course: courseId,
      lang,
      estMinutes: practiceMinutes(picked.length),
      exercises: picked.map((p) => p.exercise),
    },
    courseId,
    dueToday: due.length,
  };
}
