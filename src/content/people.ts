import { z } from 'zod';

import { PEOPLE_COURSE_ID } from '../domain/config.ts';

import { COURSE_ID, LESSON_ID } from './schema';

/* People of the Bible (D98): content/people.json. Each person is one level of the course
   `bible-people` (level = `order`) and lists that level's lessons, `pp-<order>-<nn>`. */

/** The lesson ID code of People of the Bible (D98). */
export const PEOPLE_LESSON_CODE = 'pp';

const Words = z.strictObject({ en: z.string().min(1), hy: z.string().min(1) });

export const PersonSchema = z.strictObject({
  id: z.string().regex(COURSE_ID),
  order: z.number().int().min(1),
  name: Words,
  subtitle: Words,
  /** The symbol drawn as the person's logo (no faces). */
  icon: z.string().regex(COURSE_ID),
  /** D98: empty until the person has lessons; the app hides them meanwhile. */
  lessons: z.array(z.string().regex(LESSON_ID)),
  related: z.array(z.string().regex(COURSE_ID)),
});

export const PeopleFileSchema = z.strictObject({
  version: z.literal(1),
  /** Empty until the people's lessons are written (D98): the folder then stays hidden. */
  people: z.array(PersonSchema),
});

export type Person = z.infer<typeof PersonSchema>;
export type PeopleFile = z.infer<typeof PeopleFileSchema>;

export const PEOPLE_PATH = 'content/people.json';

/** Where each lesson file sits: its course, level and position, and the languages it exists in. */
export type LessonPlace = {
  course: string;
  level: number;
  position: number;
  langs: ReadonlySet<string>;
};
export type LessonPlaces = ReadonlyMap<string, LessonPlace>;

const LANGUAGES = ['en', 'hy'] as const;

/**
 * D98: People of the Bible is its own course (`bible-people`), one level per person, level =
 * `order`. A person lists exactly the lessons of their level, in position order, each in hy and en;
 * no person uses a lesson of another course; every People of the Bible lesson belongs to exactly
 * one person. Every related person exists, nothing appears twice, and names and subtitles have no
 * digits (R14). Returns one message per problem; none means the file is good.
 */
export function checkPeople(data: unknown, lessons: LessonPlaces): string[] {
  const parsed = PeopleFileSchema.safeParse(data);
  if (!parsed.success) {
    return parsed.error.issues.map((i) => `${PEOPLE_PATH} › ${i.path.join('.')}: ${i.message}`);
  }
  const { people } = parsed.data;
  const errors: string[] = [];
  const at = (p: Person, field: string, message: string) =>
    errors.push(`${PEOPLE_PATH} › ${p.id}.${field}: ${message}`);
  const twice = <T>(values: readonly T[]) =>
    [...new Set(values.filter((v, i) => values.indexOf(v) !== i))];

  for (const id of twice(people.map((p) => p.id))) errors.push(`${PEOPLE_PATH}: id ${id} twice`);
  for (const n of twice(people.map((p) => p.order)))
    errors.push(`${PEOPLE_PATH}: order ${n} twice`);
  for (const icon of twice(people.map((p) => p.icon)))
    errors.push(`${PEOPLE_PATH}: icon ${icon} twice`);
  for (const id of twice(people.flatMap((p) => p.lessons)))
    errors.push(`${PEOPLE_PATH}: ${id} belongs to more than one person`);

  const ids = new Set(people.map((p) => p.id));
  for (const p of people) {
    for (const lang of LANGUAGES) {
      if (/\d/.test(p.name[lang])) at(p, `name.${lang}`, 'no digits (R14)');
      if (/\d/.test(p.subtitle[lang])) at(p, `subtitle.${lang}`, 'no digits (R14)');
    }
    for (const id of p.lessons) {
      if (!id.startsWith(`${PEOPLE_LESSON_CODE}-`)) {
        at(p, 'lessons', `${id} is not a People of the Bible lesson (only ${PEOPLE_LESSON_CODE}- lessons)`);
        continue;
      }
      const place = lessons.get(id);
      for (const lang of LANGUAGES) {
        if (!place?.langs.has(lang)) at(p, 'lessons', `${id} has no ${lang} lesson`);
      }
      if (place && (place.course !== PEOPLE_COURSE_ID || place.level !== p.order)) {
        at(p, 'lessons', `${id} is in ${place.course} level ${place.level}, not ${PEOPLE_COURSE_ID} level ${p.order}`);
      }
    }
    const own = [...lessons]
      .filter(([, l]) => l.course === PEOPLE_COURSE_ID && l.level === p.order)
      .sort(([, a], [, b]) => a.position - b.position)
      .map(([id]) => id);
    if (own.join() !== p.lessons.join()) {
      at(p, 'lessons', `must be the lessons of level ${p.order} in order: ${own.join(', ') || 'none'}`);
    }
    for (const id of twice(p.related)) at(p, 'related', `${id} twice`);
    for (const id of p.related) {
      if (id === p.id) at(p, 'related', 'a person is not related to themselves');
      else if (!ids.has(id)) at(p, 'related', `unknown person ${id}`);
    }
  }
  const listed = new Set(people.flatMap((p) => p.lessons));
  for (const [id, l] of lessons) {
    if (l.course === PEOPLE_COURSE_ID && !listed.has(id)) {
      errors.push(`${PEOPLE_PATH}: ${id} belongs to no person`);
    }
  }
  return errors;
}

/** Where each lesson of `files` (lesson files only) sits, with the languages it exists in. */
export function lessonPlaces(files: readonly { path: string; data: unknown }[]): Map<string, LessonPlace> {
  const out = new Map<string, LessonPlace & { langs: Set<string> }>();
  for (const f of files) {
    if (f.path.endsWith('/course.json') || typeof f.data !== 'object' || f.data === null) continue;
    const { id, lang, course, level, position } = f.data as Record<string, unknown>;
    if (typeof id !== 'string' || typeof lang !== 'string' || typeof course !== 'string') continue;
    if (typeof level !== 'number' || typeof position !== 'number') continue;
    const place = out.get(id) ?? { course, level, position, langs: new Set<string>() };
    place.langs.add(lang);
    out.set(id, place);
  }
  return out;
}
