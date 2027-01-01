import { env, type ContentChannel } from '@/config/env';
import { PEOPLE_COURSE_ID } from '@/domain/config.ts';
import { err, ok, type Result } from '@/lib/result';

import { showsTestCourse } from './devOnly';
import { bundledCourses, bundledLessons } from './generated/bundled';
import * as testCourse from './generated/devBundled';
import {
  CONTENT_LANGUAGES,
  CourseSchema,
  LessonSchema,
  type ContentLanguage,
  type Course,
  type Lesson,
} from './schema';

export type LessonEntry = {
  lesson: Lesson;
  /** Not approved yet: shows a "Draft" badge (R23). Never true in production. */
  isDraft: boolean;
  /** Shown in the other language because this one has no version yet (D32). */
  isFallbackLanguage: boolean;
};

export type ContentError =
  | { kind: 'invalid-content'; message: string }
  | { kind: 'unknown-course'; courseId: string }
  | { kind: 'unknown-lesson'; lessonId: string };

type Bundle = { courses: readonly unknown[]; lessons: readonly unknown[] };
type Parsed = { courses: Course[]; lessons: Lesson[] };

/**
 * A loader over a set of course and lesson files (the bundle in the app, fixtures in tests), plus
 * the lessons of downloaded packs (R22): levels 2 and up, already checked when they were saved.
 */
export function createContentLoader(bundle: Bundle) {
  let parsed: Result<Parsed, ContentError> | null = null;
  let downloaded: readonly Lesson[] = [];
  // D108: paid Heroes lessons, only while this phone has access (features/heroes/heroesPacks.ts).
  let paid: readonly Lesson[] = [];

  // Checked once, on first use. The validator stops bad files before a build; this is the backstop.
  function load(): Result<Parsed, ContentError> {
    if (parsed) return parsed;
    const courses: Course[] = [];
    const lessons: Lesson[] = [];
    for (const raw of bundle.courses) {
      const r = CourseSchema.safeParse(raw);
      if (!r.success) return (parsed = err({ kind: 'invalid-content', message: r.error.message }));
      courses.push(r.data);
    }
    for (const raw of bundle.lessons) {
      const r = LessonSchema.safeParse(raw);
      if (!r.success) return (parsed = err({ kind: 'invalid-content', message: r.error.message }));
      lessons.push(r.data);
    }
    courses.sort((a, b) => a.order - b.order);
    return (parsed = ok({ courses, lessons }));
  }

  /** R22, D108: private stories can include level 1. Free introductions can get pack updates. */
  function allLessons(bundled: readonly Lesson[]): Lesson[] {
    const byId = new Map(bundled.map((l) => [`${l.id}/${l.lang}`, l]));
    for (const lesson of [...downloaded, ...paid]) {
      const hero = lesson.course === PEOPLE_COURSE_ID;
      if (!hero && lesson.level < 2) continue;
      const key = `${lesson.id}/${lesson.lang}`;
      const current = byId.get(key);
      if (!current || (hero && lesson.version > current.version)) byId.set(key, lesson);
    }
    return [...byId.values()];
  }

  const api = {
    /** R22: the lessons of the installed packs; replaces the previous set. */
    setDownloaded(lessons: readonly Lesson[]): void {
      downloaded = lessons;
    },

    /** D108: the paid Heroes lessons this phone may show now; replaces the previous set. */
    setPaid(lessons: readonly Lesson[]): void {
      paid = lessons;
    },

    /**
     * The courses a user picks from, in catalog order: every course but People of the Bible, which
     * opens only through its folder (D98).
     */
    getCourses(): Result<Course[], ContentError> {
      const all = load();
      return all.ok ? ok(all.value.courses.filter((c) => c.id !== PEOPLE_COURSE_ID)) : all;
    },

    /** One course by id, People of the Bible included (D98). */
    getCourse(courseId: string): Course | undefined {
      const all = load();
      return all.ok ? all.value.courses.find((c) => c.id === courseId) : undefined;
    },

    /**
     * The lessons of a course for one language, sorted by level and position. Production keeps
     * approved lessons only and never falls back (R23, D27, D39). Development and preview show
     * drafts, and the other language when a lesson has no version in this one (D32), but only in a
     * course that has lessons in this language: a course with none shows none (D99), never a
     * whole course in another language.
     */
    getLessons(
      courseId: string,
      lang: ContentLanguage,
      channel: ContentChannel,
    ): Result<LessonEntry[], ContentError> {
      const all = load();
      if (!all.ok) return all;
      if (!all.value.courses.some((c) => c.id === courseId)) {
        return err({ kind: 'unknown-course', courseId });
      }
      const visible = (l: Lesson) => channel !== 'production' || l.status === 'approved';
      const ofCourse = allLessons(all.value.lessons).filter(
        (l) => l.course === courseId && visible(l),
      );
      const entries: LessonEntry[] = [];
      if (!ofCourse.some((l) => l.lang === lang)) return ok(entries);
      for (const id of new Set(ofCourse.map((l) => l.id))) {
        const own = ofCourse.find((l) => l.id === id && l.lang === lang);
        // D32: English first, as the source of every translation.
        const other =
          ofCourse.find((l) => l.id === id && l.lang === 'en') ??
          ofCourse.find((l) => l.id === id && l.lang !== lang);
        const lesson = own ?? (channel === 'production' ? undefined : other);
        if (!lesson) continue;
        entries.push({ lesson, isDraft: lesson.status !== 'approved', isFallbackLanguage: !own });
      }
      entries.sort((a, b) => a.lesson.level - b.lesson.level || a.lesson.position - b.lesson.position);
      return ok(entries);
    },

    /**
     * D99: the languages a course has visible lessons in. A course with lessons, but none in the
     * app language, shows "not ready in this language" instead of "coming soon".
     */
    languagesOf(courseId: string, channel: ContentChannel): ContentLanguage[] {
      const all = load();
      if (!all.ok) return [];
      const visible = allLessons(all.value.lessons).filter(
        (l) => l.course === courseId && (channel !== 'production' || l.status === 'approved'),
      );
      return CONTENT_LANGUAGES.filter((lang) => visible.some((l) => l.lang === lang));
    },

    /** One lesson by id, as `getLessons` would show it; an error if it isn't visible here. */
    getLesson(
      lessonId: string,
      lang: ContentLanguage,
      channel: ContentChannel,
    ): Result<LessonEntry, ContentError> {
      const all = load();
      if (!all.ok) return all;
      const courseId = allLessons(all.value.lessons).find((l) => l.id === lessonId)?.course;
      const lessons = courseId ? api.getLessons(courseId, lang, channel) : null;
      if (lessons && !lessons.ok) return lessons;
      const entry = lessons?.value.find((e) => e.lesson.id === lessonId);
      return entry ? ok(entry) : err({ kind: 'unknown-lesson', lessonId });
    },
  };
  return api;
}

/**
 * D69: the made-up test course joins only on the development channel. Outside development Metro
 * bundles an empty file in its place (metro.config.js); this check is the second lock.
 */
export function bundleFor(
  channel: ContentChannel,
  app: Bundle = { courses: bundledCourses, lessons: bundledLessons },
  test: Bundle = { courses: testCourse.bundledCourses, lessons: testCourse.bundledLessons },
): Bundle {
  return showsTestCourse(channel)
    ? { courses: [...app.courses, ...test.courses], lessons: [...app.lessons, ...test.lessons] }
    : app;
}

const bundled = createContentLoader(bundleFor(env.contentChannel));

export const getCourses = bundled.getCourses;
export const getCourse = bundled.getCourse;
export const getLessons = bundled.getLessons;
export const getLesson = bundled.getLesson;
export const languagesOf = bundled.languagesOf;

/** The message for a course path with no lessons (D99): not in this language yet, or coming soon. */
export function emptyCourseMessage(
  courseId: string,
  lang: ContentLanguage,
  channel: ContentChannel,
  languages: (id: string, c: ContentChannel) => ContentLanguage[] = languagesOf,
): 'home.notInLanguage' | 'home.noLessons' {
  const has = languages(courseId, channel);
  return has.length > 0 && !has.includes(lang) ? 'home.notInLanguage' : 'home.noLessons';
}
/** R22: makes the installed packs' lessons visible (src/state/packs.ts calls it). */
export const setDownloadedLessons = bundled.setDownloaded;
/** D108: the paid Heroes lessons (src/state/packs.ts calls it). */
export const setPaidLessons = bundled.setPaid;
