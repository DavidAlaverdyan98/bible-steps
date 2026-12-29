import { checkPeople, lessonPlaces, PEOPLE_PATH } from '../src/content/people';
import { PEOPLE_COURSE_ID } from '../src/domain/config';

/* D98: what a People of the Bible zip may hold, checked before anything in the project changes.
   Each zip holds everything so far: content/courses/bible-people/** and people.json. */

export const PEOPLE_COURSE_DIR = `content/courses/${PEOPLE_COURSE_ID}`;

const FOLDERS = new Set(['content', 'content/courses', PEOPLE_COURSE_DIR]);

/** Problems with the zip's entries (project-relative, `/`-separated; folders without a slash). */
export function checkZipEntries(entries: readonly string[]): string[] {
  const errors: string[] = [];
  for (const raw of entries) {
    const path = raw.replace(/\/$/, '');
    const parts = path.split('/');
    if (path.startsWith('/') || /^[A-Za-z]:/.test(path) || parts.includes('..')) {
      errors.push(`${raw}: not a plain relative path`);
    } else if (
      path !== PEOPLE_PATH.replace(/^content\//, '') &&
      !FOLDERS.has(path) &&
      !path.startsWith(`${PEOPLE_COURSE_DIR}/`)
    ) {
      errors.push(`${raw}: only people.json and ${PEOPLE_COURSE_DIR}/ may be in the zip`);
    }
  }
  const files = new Set(entries);
  for (const needed of ['people.json', `${PEOPLE_COURSE_DIR}/course.json`]) {
    if (!files.has(needed)) errors.push(`the zip has no ${needed}`);
  }
  return errors;
}

/**
 * Problems with the zip's content: each lesson file sits at `<lang>/level-<level>/<id>.json` of
 * bible-people and says so, and people.json passes `checkPeople` against these lessons. The
 * full content rules run after the import (validate:content).
 */
export function checkPeopleImport(
  people: unknown,
  lessonFiles: readonly { path: string; data: unknown }[],
): string[] {
  const errors: string[] = [];
  for (const f of lessonFiles) {
    if (f.path.endsWith('/course.json')) continue;
    const { id, lang, course, level } = (f.data ?? {}) as Record<string, unknown>;
    const expected = `${PEOPLE_COURSE_DIR}/${String(lang)}/level-${String(level)}/${String(id)}.json`;
    if (course !== PEOPLE_COURSE_ID) errors.push(`${f.path}: course is not ${PEOPLE_COURSE_ID}`);
    else if (f.path !== expected) errors.push(`${f.path}: should be at ${expected}`);
  }
  return [...errors, ...checkPeople(people, lessonPlaces(lessonFiles))];
}
