// GENERATED – do not edit. Copied from src/domain/people.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { lessonStates, type LessonState } from './unlock.ts';

/* People of the Bible (D96). A person lists existing lessons of any course in story order. The
   first is always open; each next one opens once the one before it is done. A lesson is done
   everywhere at once, so finishing it here counts as finishing it in its course, but it never
   opens the lesson after it on the course road (unlock.ts). */

export type PersonPath = { personId: string; lessonIds: readonly string[] };

/** A course's order and stored mark, as `lessonStates` takes them. */
export type CourseRoad = { orderedIds: readonly string[]; mark: string | null };

/**
 * R23, D96: each person with only the lessons known here (the server's catalog; on the phone, the
 * lessons this build shows). The chain closes over the gaps; a person left with none is dropped.
 */
export function knownPaths(
  people: readonly PersonPath[],
  isKnown: (lessonId: string) => boolean,
): PersonPath[] {
  return people
    .map((p) => ({ personId: p.personId, lessonIds: p.lessonIds.filter(isKnown) }))
    .filter((p) => p.lessonIds.length > 0);
}

/** D96: the states of a person's lessons, in their story order. */
export function personLessonStates(
  lessonIds: readonly string[],
  completedIds: Iterable<string>,
): { id: string; state: LessonState }[] {
  const completed = new Set(completedIds);
  return lessonIds.map((id, i) => {
    const before = lessonIds[i - 1];
    const open = i === 0 || (before !== undefined && completed.has(before));
    return { id, state: completed.has(id) ? 'done' : open ? 'current' : 'locked' };
  });
}

/** D96: whether the lesson is open on its course road, and in at least one person's list. */
export function lessonOpenness(
  lessonId: string,
  course: CourseRoad,
  people: readonly PersonPath[],
  completedIds: Iterable<string>,
): { inCourse: boolean; inPerson: boolean } {
  const completed = new Set(completedIds);
  const road = lessonStates(course.orderedIds, completed, course.mark);
  const inCourse = road.some((s) => s.id === lessonId && s.state !== 'locked');
  const inPerson = people.some((p) =>
    personLessonStates(p.lessonIds, completed).some(
      (s) => s.id === lessonId && s.state !== 'locked',
    ),
  );
  return { inCourse, inPerson };
}

/** D96: a lesson may be played (and its result accepted) if its course or any person opens it. */
export function isLessonOpen(
  lessonId: string,
  course: CourseRoad,
  people: readonly PersonPath[],
  completedIds: Iterable<string>,
): boolean {
  const { inCourse, inPerson } = lessonOpenness(lessonId, course, people, completedIds);
  return inCourse || inPerson;
}
