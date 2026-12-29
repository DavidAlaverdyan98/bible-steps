import { useMemo } from 'react';

import { env } from '@/config/env';
import { getCourses, getLesson, getLessons } from '@/content/loader';
import { PEOPLE } from '@/content/peopleData';
import type { CourseRoad } from '@/domain/people.ts';
import { doneLessonIds } from '@/domain/preview.ts';
import {
  openInSomePerson,
  peopleViews,
  type LessonLookup,
  type PeopleInput,
  type PersonView,
} from './peopleModel';

import { usePacks } from './packs';
import { useContentLanguage, useMyResults } from './selectors';
import { useServer } from './server';

const LESSON_LEVEL = /^([a-z]{2,3})-(\d+)-\d{2,}$/;

/** D96: what People of the Bible needs from the phone, recomputed when lessons or progress change. */
function usePeopleInput(): PeopleInput {
  const lang = useContentLanguage();
  const results = useMyResults();
  const snapshot = useServer((s) => s.snapshot);
  const packsRevision = usePacks((s) => s.revision);
  const manifest = usePacks((s) => s.known);
  return useMemo(() => {
    void packsRevision; // a dependency only: the loader reads the packs it stands for
    const channel = env.contentChannel;
    const courses = getCourses();
    const list = courses.ok ? courses.value : [];
    const byCode = new Map(list.map((c) => [c.code, c.id]));
    const lookup = (lessonId: string): LessonLookup => {
      const here = getLesson(lessonId, lang, channel);
      if (here.ok) return { kind: 'here', entry: here.value };
      // R22: a level 2+ lesson whose pack this phone hasn't downloaded yet.
      const match = LESSON_LEVEL.exec(lessonId);
      const courseId = match ? byCode.get(match[1] ?? '') : undefined;
      const level = Number(match?.[2]);
      const coming = manifest.some(
        (p) =>
          p.course === courseId &&
          p.level === level &&
          (p.lang === lang || channel !== 'production'),
      );
      return courseId && coming ? { kind: 'coming', courseId } : { kind: 'absent' };
    };
    const done = new Set(list.flatMap((c) => doneLessonIds(snapshot, results, c.id)));
    const roads = new Map<string, CourseRoad>(
      list.map((c) => {
        const r = getLessons(c.id, lang, channel);
        return [
          c.id,
          {
            orderedIds: r.ok ? r.value.map((e) => e.lesson.id) : [],
            mark: snapshot?.courses.find((s) => s.courseId === c.id)?.currentLessonId ?? null,
          },
        ];
      }),
    );
    return { people: PEOPLE, lookup, done, roads };
  }, [lang, results, snapshot, packsRevision, manifest]);
}

/** D96: every person this build shows (production: approved lessons only, R23), in order. */
export function usePeople(): PersonView[] {
  const input = usePeopleInput();
  return useMemo(() => peopleViews(input), [input]);
}

/** D96: one person, or null if this build doesn't show them. */
export function usePerson(personId: string): PersonView | null {
  return usePeople().find((v) => v.person.id === personId) ?? null;
}

/** D96: a lesson some person's list opens, so the lesson screen plays it off the road too. */
export function useOpenInSomePerson(lessonId: string): boolean {
  const input = usePeopleInput();
  return useMemo(() => openInSomePerson(lessonId, input), [lessonId, input]);
}
