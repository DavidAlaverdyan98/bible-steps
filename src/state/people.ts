import { useMemo } from 'react';

import { heroOutline } from '@/content/heroesOutline';
import type { LessonEntry } from '@/content/loader';
import type { ContentLanguage, PassageRef } from '@/content/schema';
import type { Person } from '@/content/people';
import { PEOPLE } from '@/content/peopleData';
import { PEOPLE_COURSE_ID } from '@/domain/config.ts';

import { doneLessonIds } from '@/domain/preview.ts';

import { useHeroesUnlocked } from './heroes';
import { usePacks } from './packs';
import { useContentLanguage, useLessonStates, useMyResults } from './selectors';
import { useServer } from './server';

/* People of the Bible on the phone (D98): one course, `bible-people`, where each person is one
   level (level = `order`). Its lessons open per person (src/domain/unlock.ts). */

/** D108: `paid` needs Bible Heroes (tap opens the plans); `downloading` is open but its pack is
    still coming. */
export type PersonLessonState = 'done' | 'open' | 'locked' | 'paid' | 'downloading';

export type PersonLesson = {
  lessonId: string;
  state: PersonLessonState;
  title: string;
  passageLabel: string;
  passageRef: PassageRef;
  lang: ContentLanguage;
  /** The lesson on this phone; null for a paid lesson whose body isn't here (D108). */
  entry: LessonEntry | null;
};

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
  const results = useMyResults();
  const snapshot = useServer((s) => s.snapshot);
  const completed = useMemo(
    () => new Set(doneLessonIds(snapshot, results, PEOPLE_COURSE_ID)),
    [snapshot, results],
  );
  const manifest = usePacks((s) => s.known);
  const lang = useContentLanguage();
  const unlocked = useHeroesUnlocked();
  return useMemo(
    () =>
      PEOPLE.flatMap((person): PersonView[] => {
        if (person.lessons.length === 0) return [];
        const here = lessons
          .filter((l) => l.entry.lesson.level === person.order)
          .map(({ entry, state }): PersonLesson & { position: number } => ({
            lessonId: entry.lesson.id,
            state: state === 'current' ? 'open' : state,
            title: entry.lesson.title,
            passageLabel: entry.lesson.passageLabel,
            passageRef: entry.lesson.passageRef,
            lang: entry.lesson.lang,
            entry,
            position: entry.lesson.position,
          }));
        // D108: paid lessons not on the phone show their title and a lock (or downloading).
        const ids = new Set(here.map((l) => l.lessonId));
        const paid = heroOutline(person.order, lang)
          .filter((o) => !ids.has(o.id))
          .map((o): PersonLesson & { position: number } => ({
            lessonId: o.id,
            state: unlocked ? 'downloading' : 'paid',
            title: o.title,
            passageLabel: o.passageLabel,
            passageRef: o.passageRef,
            lang: o.lang,
            entry: null,
            position: o.position,
          }));
        const own: PersonLesson[] = [...here, ...paid]
          .sort((a, b) => a.position - b.position)
          .map(({ position: _, ...row }) => row);
        const coming = manifest.some(
          (p) => p.course === PEOPLE_COURSE_ID && p.level === person.order,
        );
        if (own.length === 0 && !coming) return [];
        const done = person.lessons.filter((id) => completed.has(id)).length;
        return [
          {
            person,
            lessons: own,
            done,
            finished: done === person.lessons.length,
            onPhone: own.length > 0,
          },
        ];
      }),
    [lessons, manifest, completed, lang, unlocked],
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
