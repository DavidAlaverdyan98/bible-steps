// GENERATED – do not edit. Copied from src/domain/review.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import {
  PEOPLE_COURSE_ID,
  PRACTICE_ITEMS_PER_MINUTE,
  PRACTICE_MAX_ITEMS,
  PRACTICE_MIN_ITEMS,
  REVIEW_INTERVAL_DAYS,
  REVIEW_MAX_LEVEL,
} from './config.ts';
import { heroesLessonIsPaid } from './heroAccess.ts';
import { isUnsent } from './preview.ts';
import { addDays, type LocalDate } from './time.ts';
import type { SessionResult } from './types.ts';

/* The review queue and Practice (R16–R20, D8, D15, D17). The server keeps the official queue; the
   phone shows it plus its unsent results, with the same functions (D60, D64). */

export type ReviewLevel = 1 | 2 | 3 | 4 | 5;

export type ReviewItem = {
  readonly exerciseId: string;
  readonly courseId: string;
  readonly lessonId: string;
  readonly level: ReviewLevel;
  readonly dueDate: LocalDate;
};

export type LessonAnswer = {
  exerciseId: string;
  courseId: string;
  lessonId: string;
  correct: boolean;
};

/** What a result needs to change the queue. */
export type ReviewResult = Pick<
  SessionResult,
  'kind' | 'courseId' | 'lessonId' | 'localDate' | 'wrongExerciseIds' | 'practiceAnswers'
>;

/** R18: an item at this level comes due this many days after it was answered. */
function dueAfter(level: ReviewLevel, on: LocalDate): LocalDate {
  return addDays(on, REVIEW_INTERVAL_DAYS[level - 1] ?? REVIEW_INTERVAL_DAYS[0]);
}

function levelUp(level: ReviewLevel): ReviewLevel {
  return level >= REVIEW_MAX_LEVEL ? level : ((level + 1) as ReviewLevel);
}

/**
 * R16, D15: a wrong answer in a lesson puts the exercise at level 1, due the next day, whether it
 * was queued or not. A right answer in a lesson changes nothing (only Practice moves levels up).
 */
export function afterLessonAnswer(
  item: ReviewItem | undefined,
  answer: LessonAnswer,
  on: LocalDate,
): ReviewItem | undefined {
  if (answer.correct) return item;
  return {
    exerciseId: answer.exerciseId,
    courseId: item?.courseId ?? answer.courseId,
    lessonId: item?.lessonId ?? answer.lessonId,
    level: 1,
    dueDate: dueAfter(1, on),
  };
}

/** R17, D15: right moves up one level (5 stays 5); wrong goes back to level 1. */
export function afterPracticeAnswer(item: ReviewItem, correct: boolean, on: LocalDate): ReviewItem {
  const level = correct ? levelUp(item.level) : 1;
  return { ...item, level, dueDate: dueAfter(level, on) };
}

/**
 * The queue after one finished lesson or Practice session, on that result's date. A Practice
 * answer counts once per item, and only for an item due that day (R19): answers about items not
 * queued (removed, D17) or not due yet (e.g. already practised on another phone) are ignored.
 * Sorted by exercise ID.
 */
export function applyResult(items: readonly ReviewItem[], result: ReviewResult): ReviewItem[] {
  const queue = new Map(items.map((i) => [i.exerciseId, i]));
  if (result.kind === 'lesson' && result.lessonId !== null) {
    for (const exerciseId of new Set(result.wrongExerciseIds)) {
      const answer = { exerciseId, courseId: result.courseId, lessonId: result.lessonId };
      const next = afterLessonAnswer(
        queue.get(exerciseId),
        { ...answer, correct: false },
        result.localDate,
      );
      if (next) queue.set(exerciseId, next);
    }
  }
  if (result.kind === 'practice') {
    const answered = new Set<string>();
    for (const { exerciseId, correct } of result.practiceAnswers ?? []) {
      const queued = queue.get(exerciseId);
      if (!queued || answered.has(exerciseId) || queued.dueDate > result.localDate) continue;
      answered.add(exerciseId);
      queue.set(exerciseId, afterPracticeAnswer(queued, correct, result.localDate));
    }
  }
  return [...queue.values()].sort((a, b) => a.exerciseId.localeCompare(b.exerciseId));
}

/**
 * R19, D98: the items Practice uses: those of active courses, plus People of the Bible, which is
 * never in "My courses" but counts like any course. D108: while Bible Heroes is not open, paid
 * lessons' items are left out (they stay in the queue, with their strength and due date).
 */
export function practiceItems(
  items: readonly ReviewItem[],
  activeCourseIds: ReadonlySet<string>,
  heroesOpen = true,
): ReviewItem[] {
  return items.filter(
    (i) =>
      (activeCourseIds.has(i.courseId) || i.courseId === PEOPLE_COURSE_ID) &&
      (heroesOpen || !heroesLessonIsPaid(i.courseId, i.lessonId)),
  );
}

/** R19, R20, D15: items due today or earlier, weakest first, then the earliest due. */
export function dueItems(items: readonly ReviewItem[], today: LocalDate): ReviewItem[] {
  return items
    .filter((i) => i.dueDate <= today)
    .sort(
      (a, b) =>
        a.level - b.level ||
        a.dueDate.localeCompare(b.dueDate) ||
        a.exerciseId.localeCompare(b.exerciseId),
    );
}

/** D8: minutes left in today's goal × 3 items, between 6 and 30; 6 once the goal is met. */
export function practiceSize(minutesLeft: number): number {
  if (minutesLeft <= 0) return PRACTICE_MIN_ITEMS;
  return Math.min(
    PRACTICE_MAX_ITEMS,
    Math.max(PRACTICE_MIN_ITEMS, Math.ceil(minutesLeft * PRACTICE_ITEMS_PER_MINUTE)),
  );
}

/** D8: one item counts as 20 seconds; minutes = items answered ÷ 3, rounded up. */
export function practiceMinutes(itemsAnswered: number): number {
  return Math.ceil(Math.max(0, itemsAnswered) / PRACTICE_ITEMS_PER_MINUTE);
}

/** D64: the course a Practice session is saved under: the one with most items; ties to the first. */
export function practiceCourse(items: readonly Pick<ReviewItem, 'courseId'>[]): string | null {
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i.courseId, (counts.get(i.courseId) ?? 0) + 1);
  let best: string | null = null;
  for (const [courseId, n] of counts)
    if (best === null || n > (counts.get(best) ?? 0)) best = courseId;
  return best;
}

export type CatalogExercises = { lessonId: string; exerciseIds: readonly string[] };

/**
 * D17: the queued exercises that no longer exist: their lesson left the catalog, or it lists its
 * exercises and none of the catalog's lessons has this one. A lesson whose list is still empty
 * (published before the lists existed) removes nothing.
 */
export function removedExercises(
  items: readonly Pick<ReviewItem, 'exerciseId' | 'lessonId'>[],
  catalog: readonly CatalogExercises[],
): string[] {
  const lessons = new Map(catalog.map((l) => [l.lessonId, l.exerciseIds.length > 0]));
  const known = new Set(catalog.flatMap((l) => l.exerciseIds));
  return items
    .filter((i) => {
      const listed = lessons.get(i.lessonId);
      return listed === undefined || (listed && !known.has(i.exerciseId));
    })
    .map((i) => i.exerciseId);
}

/** D64: the official queue saved on the phone, with the number of the last change it has. */
export type ReviewQueue = { cursor: number; items: ReviewItem[] };

/** D64: from the sync reply: the whole queue (`full`), or the changes after the phone's cursor. */
export type ReviewDelta = {
  cursor: number;
  full: boolean;
  items: ReviewItem[];
  deleted: string[];
};

/** D64: the saved queue after a sync reply. Sorted by exercise ID. */
export function mergeReview(saved: ReviewQueue | null, delta: ReviewDelta): ReviewQueue {
  const queue = new Map(delta.full ? [] : (saved?.items ?? []).map((i) => [i.exerciseId, i]));
  for (const exerciseId of delta.deleted) queue.delete(exerciseId);
  for (const i of delta.items) queue.set(i.exerciseId, i);
  return {
    cursor: delta.cursor,
    items: [...queue.values()].sort((a, b) => a.exerciseId.localeCompare(b.exerciseId)),
  };
}

/**
 * D60, D64: what the phone shows: the official queue plus the results the server hasn't judged
 * yet, applied in the order they were finished. Without an account every result is unsent, so the
 * queue comes from this phone alone.
 */
export function previewReview(
  official: readonly ReviewItem[],
  results: readonly (ReviewResult & Pick<SessionResult, 'finishedAt' | 'sync'>)[],
): ReviewItem[] {
  return results
    .filter(isUnsent)
    .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))
    .reduce<ReviewItem[]>((queue, r) => applyResult(queue, r), [...official]);
}
