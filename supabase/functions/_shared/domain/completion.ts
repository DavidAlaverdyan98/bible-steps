// GENERATED – do not edit. Copied from src/domain/completion.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* Level and course complete (S16, R4, D67); a person's story finished (D98). */

import { PEOPLE_COURSE_ID } from './config.ts';

export type Completion =
  | { readonly kind: 'level'; readonly level: number; readonly nextLevel: number | null }
  | { readonly kind: 'course' }
  /** D98: a person in People of the Bible, whose level is the person's `order`. */
  | { readonly kind: 'person'; readonly level: number };

export type CompletionInput = {
  /** The lesson's course: People of the Bible completes a person, never a level or the course. */
  readonly courseId?: string;
  /** The lesson just finished. */
  readonly lessonId: string;
  /** The course's lessons on this phone, with their levels. */
  readonly lessons: readonly { readonly id: string; readonly level: number }[];
  /** Every level the course has, also those not downloaded yet (R22). */
  readonly courseLevels: readonly number[];
  /** Lessons done before this one, on this phone or (signed in) on the account. */
  readonly doneBefore: Iterable<string>;
};

/**
 * D67: what finishing `lessonId` just completed, or null. Only the first finish counts, so the
 * screen shows once: a lesson already done (a repeat, or done on another phone) completes nothing.
 * The course is complete when every level it has is on the phone and done; otherwise the lesson's
 * level is, once all its lessons are done.
 */
export function completionAfter(input: CompletionInput): Completion | null {
  const done = new Set(input.doneBefore);
  if (done.has(input.lessonId)) return null;
  const lesson = input.lessons.find((l) => l.id === input.lessonId);
  if (!lesson) return null;
  done.add(lesson.id);
  const allDone = (level: number) => {
    const ids = input.lessons.filter((l) => l.level === level);
    return ids.length > 0 && ids.every((l) => done.has(l.id));
  };
  if (!allDone(lesson.level)) return null;
  // D98: people don't lock each other, so no level opens and the course never "completes".
  if (input.courseId === PEOPLE_COURSE_ID) return { kind: 'person', level: lesson.level };
  const levels = [...new Set([...input.courseLevels, lesson.level])].sort((a, b) => a - b);
  if (levels.every(allDone)) return { kind: 'course' };
  const nextLevel = levels.find((l) => l > lesson.level) ?? null;
  return { kind: 'level', level: lesson.level, nextLevel };
}
