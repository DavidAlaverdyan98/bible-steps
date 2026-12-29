import { useMemo } from 'react';

import type { LessonEntry } from '@/content/loader';
import type { Person } from '@/content/people';
import { PEOPLE } from '@/content/peopleData';
import { PEOPLE_COURSE_ID } from '@/domain/config.ts';

import { usePacks } from './packs';
import { useLessonStates } from './selectors';

/* People of the Bible on the phone (D98): one course, `bible-people`, where each person is one
   level (level = `order`). Its lessons open per person (src/domain/unlock.ts). */

export type PersonLessonState = 'done' | 'open' | 'locked';

export type PersonLesson = { lessonId: string; entry: LessonEntry; state: PersonLessonState };

export type PersonView = {
  person: Person;
  /** The person's lessons on this phone, in story order; empty while their pack downloads. */
  lessons: PersonLesson[];
  done: number;
  /** Every lesson done; a lesson added later takes the mark away until it is done. */
  finished: boolean;
  /** False while the person's pack isn't on the phone yet (R22). */
  onPhone: boolean;
};

/**
 * D98: every person this build shows, in `order`: those with lessons on the phone (production:
 * approved ones only, R23) and those whose pack the manifest lists but the phone hasn't downloaded.
 * A person whose `lessons` in people.json is still empty is hidden everywhere: the list, related
 * people and suggestions all come from this list.
 */
export function usePeople(): PersonView[] {
  const lessons = useLessonStates(PEOPLE_COURSE_ID);
  const manifest = usePacks((s) => s.known);
  return useMemo(
    () =>
      PEOPLE.flatMap((person): PersonView[] => {
        if (person.lessons.length === 0) return [];
        const own = lessons
          .filter((l) => l.entry.lesson.level === person.order)
          .map(({ entry, state }) => ({
            lessonId: entry.lesson.id,
            entry,
            state: state === 'current' ? ('open' as const) : state,
          }));
        const coming = manifest.some(
          (p) => p.course === PEOPLE_COURSE_ID && p.level === person.order,
        );
        if (own.length === 0 && !coming) return [];
        const done = own.filter((l) => l.state === 'done').length;
        return [
          {
            person,
            lessons: own,
            done,
            finished: own.length > 0 && done === own.length,
            onPhone: own.length > 0,
          },
        ];
      }),
    [lessons, manifest],
  );
}

/**
 * D98: up to three people to open after finishing one: the related people not finished yet, or
 * else the next unfinished person in the list (after this one, then from the start).
 */
export function nextPeople(personId: string, people: readonly PersonView[]): PersonView[] {
  const me = people.find((p) => p.person.id === personId);
  if (!me) return [];
  const related = me.person.related
    .flatMap((id) => people.find((p) => p.person.id === id) ?? [])
    .filter((p) => !p.finished)
    .slice(0, 3);
  if (related.length > 0) return related;
  const at = people.indexOf(me);
  const after = [...people.slice(at + 1), ...people.slice(0, at)];
  const next = after.find((p) => !p.finished);
  return next ? [next] : [];
}
