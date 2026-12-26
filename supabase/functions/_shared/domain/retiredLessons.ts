// GENERATED – do not edit. Copied from src/domain/retiredLessons.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* D94: on Dec 26, 2026 the first 50 draft lessons (Simple Bible levels 1–3, Deeper Bible levels
   1–2) were replaced by a new set that reuses their IDs. Their results stay, so minutes, streak
   days and challenge points don't change, but under a retired ID, so they never mark a new lesson
   done or unlock one. The same retired ID is used on the phone and on the server
   (supabase/scripts/retire-old-lessons.sql). */

export const RETIRED_SUFFIX = '.old';

/** Every old lesson had 6 or 7 exercises; every new one has 5. */
export const MIN_OLD_EXERCISES = 6;

/** New exercises are numbered from e21, so e1–e20 of a replaced lesson are old ones. */
const FIRST_NEW_EXERCISE = 21;

const ids = (code: string, levels: number): string[] =>
  Array.from({ length: levels * 5 }, (_, i) => `${code}-${Math.floor(i / 5) + 1}-0${(i % 5) + 1}`);

/** The 25 lesson IDs (50 lessons in hy and en) whose lessons were replaced. */
export const REPLACED_LESSON_IDS: ReadonlySet<string> = new Set([...ids('sb', 3), ...ids('db', 2)]);

export function retiredId(lessonId: string): string {
  return `${lessonId}${RETIRED_SUFFIX}`;
}

type Retirable = {
  kind: 'lesson' | 'practice';
  lessonId: string | null;
  exerciseCount: number;
  wrongExerciseIds: string[];
};

/** A result of one of the old lessons: a replaced ID and the old lessons' exercise count. */
export function isOldResult(r: Omit<Retirable, 'wrongExerciseIds'>): boolean {
  return (
    r.kind === 'lesson' &&
    r.lessonId !== null &&
    REPLACED_LESSON_IDS.has(r.lessonId) &&
    r.exerciseCount >= MIN_OLD_EXERCISES
  );
}

/**
 * The result under its retired ID, without Practice entries (its exercises no longer exist).
 * Anything else comes back unchanged, so running it twice changes nothing.
 */
export function retireResult<T extends Retirable>(r: T): T {
  if (!isOldResult(r) || r.lessonId === null) return r;
  return { ...r, lessonId: retiredId(r.lessonId), wrongExerciseIds: [] };
}

/**
 * Completed lesson IDs saved before the new lessons arrived: the replaced ones get the retired ID.
 * Only for data saved before the switch, which can't hold a new lesson's ID.
 */
export function retireLessonIds(lessonIds: readonly string[]): string[] {
  return lessonIds.map((id) => (REPLACED_LESSON_IDS.has(id) ? retiredId(id) : id));
}

/** An exercise of an old lesson, e.g. sb-1-01-e3 (Practice drops these). */
export function isOldExerciseId(exerciseId: string): boolean {
  const match = /^(.+)-e(\d+)$/.exec(exerciseId);
  if (!match?.[1] || !match[2]) return false;
  return REPLACED_LESSON_IDS.has(match[1]) && Number(match[2]) < FIRST_NEW_EXERCISE;
}
