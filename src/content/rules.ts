import type { z } from 'zod';

import type { ContentChannel } from '@/config/parseEnv';

import { LANGUAGES } from '@/domain/languages.ts';

import { isTestCourseFile, showsTestCourse } from './devOnly';
import { CourseSchema, LessonSchema, type Course, type Lesson } from './schema';
import { userTexts, type FieldText } from './texts';

/* The validator rules of docs/content-format.md. Pure: the script reads the files, this decides. */

/** A file as read from disk; `path` uses forward slashes, from the project root. */
export type ContentFile = { path: string; data: unknown };

export type Issue = { level: 'error' | 'warning'; path: string; field: string; message: string };

export type ValidateInput = {
  /** Every JSON file under content/courses/. */
  files: ContentFile[];
  /** src/i18n/locales/*.json, checked for TODO-HY and TODO-RU (D30) and app names. */
  locales: ContentFile[];
  channel: ContentChannel;
};

/** Rule 3: other apps' names, matched as whole words, any case. Extend as needed. */
export const OTHER_APP_NAMES = ['Duolingo', 'Babbel', 'Memrise', 'Busuu', 'Quizlet', 'Kahoot'];

const VERSE_NUMBER = /\d+\s*[:։.]\s*\d+/;
const QUOTED = [/"([^"]*)"/g, /«([^»]*)»/g, /“([^”]*)”/g];
const MAX_QUOTE_WORDS = 12;
const APP_NAME = new RegExp(
  `(?<![\\p{L}\\p{N}])(${OTHER_APP_NAMES.join('|')})(?![\\p{L}\\p{N}])`,
  'iu',
);
/** D30, D99: a translation still to do, TODO-HY, TODO-RU… (English is the source). */
const PLACEHOLDER = new RegExp(`TODO-(${LANGUAGES.filter((l) => l !== 'en').map((l) => l.toUpperCase()).join('|')})\\b`);
const COURSE_PATH = /^content\/courses\/([^/]+)\/course\.json$/;
const LESSON_PATH = /^content\/courses\/([^/]+)\/([^/]+)\/level-(\d+)\/([^/]+)\.json$/;

/** "path › field: message", the validator's output line. */
export function formatIssue(issue: Issue): string {
  const where = issue.field ? `${issue.path} › ${issue.field}` : issue.path;
  return `${issue.level === 'warning' ? 'warning: ' : ''}${where}: ${issue.message}`;
}

/** Sentences end with . ! ? … or the Armenian full stop ։ (a closing quote may follow). */
export function countSentences(s: string): number {
  return s.split(/[.!?…։]+["”»]?(?=\s|$)/).filter((part) => part.trim().length > 0).length;
}

type ParsedLesson = { path: string; lesson: Lesson; folder: RegExpExecArray };

export function validateContent({ files, locales, channel }: ValidateInput): Issue[] {
  const issues: Issue[] = [];
  const error = (path: string, field: string, message: string) =>
    issues.push({ level: 'error', path, field, message });
  const warn = (path: string, field: string, message: string) =>
    issues.push({ level: 'warning', path, field, message });

  const parse = <T>(file: ContentFile, schema: z.ZodType<T>): T | null => {
    const result = schema.safeParse(file.data);
    if (result.success) return result.data;
    for (const issue of result.error.issues) error(file.path, issue.path.join('.'), issue.message);
    return null;
  };

  // Parse every file and check it sits where its content says it belongs.
  const courses = new Map<string, Course>();
  const lessons: ParsedLesson[] = [];
  for (const file of files) {
    const courseFolder = COURSE_PATH.exec(file.path);
    const lessonFolder = LESSON_PATH.exec(file.path);
    if (courseFolder) {
      const course = parse(file, CourseSchema);
      if (!course) continue;
      if (course.id !== courseFolder[1]) error(file.path, 'id', `must equal the folder name "${courseFolder[1]}"`);
      courses.set(course.id, course);
      checkTexts(file.path, userTexts.course(course));
    } else if (lessonFolder) {
      const lesson = parse(file, LessonSchema);
      if (lesson) lessons.push({ path: file.path, lesson, folder: lessonFolder });
    } else {
      error(file.path, '', 'unexpected file: courses go in <course>/course.json, lessons in <course>/<lang>/level-<n>/<id>.json');
    }
  }

  const codes = new Map<string, string>();
  for (const course of courses.values()) {
    const other = codes.get(course.code);
    if (other) error(`content/courses/${course.id}/course.json`, 'code', `"${course.code}" is already used by ${other}`);
    codes.set(course.code, course.id);
  }

  const byLangAndId = new Map<string, ParsedLesson>();
  for (const parsed of lessons) {
    const { path, lesson, folder } = parsed;
    const [, courseDir, langDir, levelDir, fileName] = folder;
    const course = courses.get(lesson.course);
    if (lesson.course !== courseDir) error(path, 'course', `must equal the folder name "${courseDir}"`);
    if (!course) error(path, 'course', `no course.json for "${lesson.course}"`);
    if (lesson.lang !== langDir) error(path, 'lang', `must equal the folder name "${langDir}"`);
    if (String(lesson.level) !== levelDir) error(path, 'level', `must equal the folder level-${levelDir}`);
    if (lesson.id !== fileName) error(path, 'id', `must equal the file name "${fileName}"`);
    if (course) {
      const expected = `${course.code}-${lesson.level}-${String(lesson.position).padStart(2, '0')}`;
      if (lesson.id !== expected) error(path, 'id', `must be ${expected} (course code, level, position)`);
      if (!course.levels.some((l) => l.level === lesson.level)) error(path, 'level', `level ${lesson.level} is not in ${course.id}/course.json`);
    }
    const key = `${lesson.lang}/${lesson.id}`;
    if (byLangAndId.has(key)) error(path, 'id', `"${lesson.id}" is used twice in ${lesson.lang}`);
    byLangAndId.set(key, parsed);

    checkTexts(path, userTexts.lesson(lesson));
    if (/\d/.test(lesson.passageLabel)) error(path, 'passageLabel', 'must describe the passage in words, without digits');
    const sentences = countSentences(lesson.summary);
    if (sentences < 2 || sentences > 3) error(path, 'summary', `must have 2–3 sentences (found ${sentences})`);
  }

  checkPositions(lessons, error);
  checkLanguages(byLangAndId, channel, error);

  // D69: the made-up test course exists on the development channel only.
  if (!showsTestCourse(channel)) {
    for (const file of files.filter((f) => isTestCourseFile(f.path))) {
      error(file.path, '', `the test course must never be on the ${channel} channel (D69)`);
    }
  }

  // Rule 7 (D30): placeholders block production only.
  for (const file of [...files, ...locales]) {
    for (const { field, value } of allStrings(file.data)) {
      const todo = PLACEHOLDER.exec(value)?.[0];
      if (!todo) continue;
      if (channel === 'production') error(file.path, field, `${todo} placeholder is not allowed in production (D30)`);
      else warn(file.path, field, `${todo} placeholder: translate before a store build`);
    }
  }
  // Rule 3 covers every string, meta included.
  for (const file of files) {
    for (const { field, value } of allStrings(file.data)) checkAppName(file.path, field, value);
  }
  // App texts are on screen too: no verse numbers (R14), clean text, no other app's name.
  for (const file of locales) {
    for (const { field, value } of allStrings(file.data)) {
      checkCleanText(file.path, field, value);
      checkAppName(file.path, field, value);
    }
  }
  return issues;

  function checkAppName(path: string, field: string, value: string) {
    const name = APP_NAME.exec(value);
    if (name) error(path, field, `must not name another app ("${name[1]}")`);
  }

  function checkTexts(path: string, texts: FieldText[]) {
    for (const { field, value } of texts) {
      checkCleanText(path, field, value);
      // Rule 2: no Scripture quoted from memory.
      for (const pattern of QUOTED) {
        for (const match of value.matchAll(pattern)) {
          const words = (match[1] ?? '').trim().split(/\s+/).filter(Boolean).length;
          if (words > MAX_QUOTE_WORDS) error(path, field, `quotes ${words} words; summarise instead of quoting (max ${MAX_QUOTE_WORDS})`);
          else warn(path, field, `short quotation ${match[0]}: check it is not Bible text`);
        }
      }
    }
  }

  /** Rule 4 (clean text) and rule 1 (R14: no chapter:verse numbers on screen). */
  function checkCleanText(path: string, field: string, value: string) {
    if (value.trim().length === 0) error(path, field, 'must not be empty');
    else if (value !== value.trim()) error(path, field, 'has spaces at the start or end');
    if (/ {2}/.test(value)) error(path, field, 'has a double space');
    if (VERSE_NUMBER.test(value)) {
      error(path, field, 'looks like a chapter and verse number; describe the passage in words (R14)');
    }
  }
}

/** Positions run 1, 2, 3… without gaps within each course, language and level. */
function checkPositions(lessons: ParsedLesson[], error: (path: string, field: string, message: string) => void) {
  const groups = new Map<string, ParsedLesson[]>();
  for (const parsed of lessons) {
    const { course, lang, level } = parsed.lesson;
    const key = `${course}/${lang}/level-${level}`;
    groups.set(key, [...(groups.get(key) ?? []), parsed]);
  }
  for (const [key, group] of groups) {
    const positions = group.map((p) => p.lesson.position).sort((a, b) => a - b);
    const gap = positions.findIndex((p, i) => p !== i + 1);
    if (gap !== -1) {
      error(`content/courses/${key}`, 'position', `positions must run 1, 2, 3… without gaps or repeats (found ${positions.join(', ')})`);
    }
  }
}

/**
 * Rule 5 always: every language has the English version's exercise ids and types, in order.
 * Rule 6, D39 and D99 in production: an approved lesson is approved in every app language.
 */
function checkLanguages(
  byLangAndId: Map<string, ParsedLesson>,
  channel: ContentChannel,
  error: (path: string, field: string, message: string) => void,
) {
  const shape = (l: Lesson) => l.exercises.map((e) => `${e.id}:${e.type}`).join(' ');
  for (const { path, lesson } of byLangAndId.values()) {
    const english = byLangAndId.get(`en/${lesson.id}`)?.lesson;
    if (english && lesson.lang !== 'en' && shape(lesson) !== shape(english)) {
      error(path, 'exercises', 'must have the same exercise ids and types, in the same order, as the en version');
    }
    if (channel !== 'production' || lesson.status !== 'approved') continue;
    for (const otherLang of LANGUAGES.filter((l) => l !== lesson.lang)) {
      const other = byLangAndId.get(`${otherLang}/${lesson.id}`)?.lesson;
      if (other?.status !== 'approved') {
        error(path, 'status', `approved here but ${other ? `"${other.status}"` : 'missing'} in ${otherLang}; production needs every language approved (D39, D99)`);
      }
    }
  }
}

/** Every string anywhere in a JSON value, with its field path (for TODO-HY, TODO-RU). */
function allStrings(value: unknown, field = ''): FieldText[] {
  if (typeof value === 'string') return [{ field, value }];
  if (Array.isArray(value)) return value.flatMap((v, i) => allStrings(v, field ? `${field}.${i}` : String(i)));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => allStrings(v, field ? `${field}.${k}` : k));
  }
  return [];
}
