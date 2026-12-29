import type { LessonEntry } from '@/content/loader';
import type { Person } from '@/content/people';
import { knownPaths, lessonOpenness, type CourseRoad, type PersonPath } from '@/domain/people.ts';

/* People of the Bible on the phone (D96): which lessons each person shows and which are open,
   from the same domain rules sync uses. Pure, so it is tested without the app around it. */

/** How this build has a lesson: on the phone, coming in a level not downloaded yet, or not here. */
export type LessonLookup =
  { kind: 'here'; entry: LessonEntry } | { kind: 'coming'; courseId: string } | { kind: 'absent' };

export type PersonLessonState = 'done' | 'open' | 'locked';

export type PersonLesson = {
  lessonId: string;
  courseId: string;
  /** Null while its level isn't downloaded yet (R22). */
  entry: LessonEntry | null;
  state: PersonLessonState;
};

export type PersonView = { person: Person; lessons: PersonLesson[]; done: number };

export type PeopleInput = {
  people: readonly Person[];
  lookup: (lessonId: string) => LessonLookup;
  done: ReadonlySet<string>;
  /** Each course's road on this phone, for lessons the road already opens. */
  roads: ReadonlyMap<string, CourseRoad>;
};

const known = (l: LessonLookup) => l.kind !== 'absent';

/**
 * R23, D96: the paths the phone judges with. A lesson coming in a pack still counts, so the chain
 * waits for it exactly as the server (which has the whole catalog) does.
 */
export function phonePaths(input: Pick<PeopleInput, 'people' | 'lookup'>): PersonPath[] {
  return knownPaths(
    input.people.map((p) => ({ personId: p.id, lessonIds: p.lessons })),
    (id) => known(input.lookup(id)),
  );
}

/**
 * D96: every person with at least one lesson here, in `order`, each lesson done, open (by the
 * person's list or by its course road) or locked.
 */
export function peopleViews(input: PeopleInput): PersonView[] {
  const paths = new Map(phonePaths(input).map((p) => [p.personId, p]));
  const views: PersonView[] = [];
  for (const person of input.people) {
    const path = paths.get(person.id);
    if (!path) continue;
    const lessons = path.lessonIds.map((lessonId): PersonLesson => {
      const found = input.lookup(lessonId);
      const courseId =
        found.kind === 'here'
          ? found.entry.lesson.course
          : found.kind === 'coming'
            ? found.courseId
            : '';
      const road = input.roads.get(courseId) ?? { orderedIds: [], mark: null };
      const open = lessonOpenness(lessonId, road, [path], input.done);
      const state: PersonLessonState = input.done.has(lessonId)
        ? 'done'
        : open.inCourse || open.inPerson
          ? 'open'
          : 'locked';
      return { lessonId, courseId, entry: found.kind === 'here' ? found.entry : null, state };
    });
    views.push({ person, lessons, done: lessons.filter((l) => l.state === 'done').length });
  }
  return views;
}

/** D96: a lesson some person's list opens (the lesson screen also plays these). */
export function openInSomePerson(
  lessonId: string,
  input: Pick<PeopleInput, 'people' | 'lookup' | 'done'>,
): boolean {
  const none: CourseRoad = { orderedIds: [], mark: null };
  return lessonOpenness(lessonId, none, phonePaths(input), input.done).inPerson;
}
