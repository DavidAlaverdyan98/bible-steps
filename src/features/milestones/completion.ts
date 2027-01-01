import { useMemo } from 'react';

import { env } from '@/config/env';
import { getCourse, getLessons } from '@/content/loader';
import { PEOPLE } from '@/content/peopleData';
import { PEOPLE_COURSE_ID } from '@/domain/config.ts';
import type { ContentLanguage, Course } from '@/content/schema';
import { completionAfter, type Completion } from '@/domain/completion.ts';
import { visibleTo } from '@/domain/ownership.ts';
import { doneLessonIds } from '@/domain/preview.ts';
import { useAccount } from '@/state/account';
import { usePacks } from '@/state/packs';
import { useProgress } from '@/state/progress';
import { useServer } from '@/state/server';

/** Every level a course has: those in course.json and those only the pack manifest knows (R22). */
function courseLevels(course: Course | undefined, courseId: string): number[] {
  const known = usePacks.getState().known.filter((k) => k.course === courseId);
  return [...(course?.levels.map((l) => l.level) ?? []), ...known.map((k) => k.level)];
}

function findCourse(courseId: string): Course | undefined {
  return getCourse(courseId);
}

/**
 * S16, D67: what finishing this lesson completes. Call it before the result is saved: "done
 * before" is read from the saved results and the server's snapshot.
 */
export function completionFor(lesson: {
  id: string;
  course: string;
  lang: ContentLanguage;
}): Completion | null {
  const lessons = getLessons(lesson.course, lesson.lang, env.contentChannel);
  if (!lessons.ok) return null;
  const results = visibleTo(useProgress.getState().results, useAccount.getState().userId);
  return completionAfter({
    courseId: lesson.course,
    lessonId: lesson.id,
    // D108: an introduction alone must never finish a longer story.
    lessons:
      lesson.course === PEOPLE_COURSE_ID
        ? PEOPLE.flatMap((p) => p.lessons.map((id) => ({ id, level: p.order })))
        : lessons.value.map((e) => ({ id: e.lesson.id, level: e.lesson.level })),
    courseLevels: courseLevels(findCourse(lesson.course), lesson.course),
    doneBefore: doneLessonIds(useServer.getState().snapshot, results, lesson.course),
  });
}

export type LevelInfo = {
  title: string;
  /** What the level is about, when course.json (or the manifest) says. */
  about: string | null;
  /** Its lessons are on this phone; if not, it downloads when online (R22). */
  onPhone: boolean;
};

/** A level's title and "about" sentence, from course.json or, for a newer level, the manifest. */
export function useLevelInfo(
  courseId: string,
  level: number | null,
  lang: ContentLanguage,
): LevelInfo | null {
  const known = usePacks((s) => s.known);
  const revision = usePacks((s) => s.revision);
  return useMemo(() => {
    void revision; // a dependency only: getLessons reads the packs it stands for
    if (level === null) return null;
    const fromCourse = findCourse(courseId)?.levels.find((l) => l.level === level);
    const fromPack = known.find((k) => k.course === courseId && k.level === level);
    const title = fromCourse?.title[lang] ?? fromPack?.title[lang];
    if (!title) return null;
    const lessons = getLessons(courseId, lang, env.contentChannel);
    const onPhone = lessons.ok && lessons.value.some((e) => e.lesson.level === level);
    return { title, about: fromCourse?.about?.[lang] ?? fromPack?.about?.[lang] ?? null, onPhone };
  }, [courseId, level, lang, known, revision]);
}
