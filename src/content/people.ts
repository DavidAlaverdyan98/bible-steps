import { z } from 'zod';

import { COURSE_ID, LESSON_ID } from './schema';

/* People of the Bible (D96): content/people.json. Each person lists existing lessons in story
   order; the lessons themselves stay in their courses and are never copied. */

const Words = z.strictObject({ en: z.string().min(1), hy: z.string().min(1) });

export const PersonSchema = z.strictObject({
  id: z.string().regex(COURSE_ID),
  order: z.number().int().min(1),
  name: Words,
  subtitle: Words,
  /** The symbol drawn as the person's logo (no faces). */
  icon: z.string().regex(COURSE_ID),
  lessons: z.array(z.string().regex(LESSON_ID)).min(1),
  related: z.array(z.string().regex(COURSE_ID)),
});

export const PeopleFileSchema = z.strictObject({
  version: z.literal(1),
  people: z.array(PersonSchema).min(1),
});

export type Person = z.infer<typeof PersonSchema>;
export type PeopleFile = z.infer<typeof PeopleFileSchema>;

export const PEOPLE_PATH = 'content/people.json';

/** Where each lesson ID exists: the languages it has a file in. */
export type LessonLanguages = ReadonlyMap<string, ReadonlySet<string>>;

const LANGUAGES = ['en', 'hy'] as const;

/**
 * D96: every lesson exists in hy and en, every related person exists, and nothing appears twice
 * (people, orders, icons, a person's lessons or related people). Names and subtitles are words
 * only: no digits (R14). Returns one message per problem; none means the file is good.
 */
export function checkPeople(data: unknown, lessons: LessonLanguages): string[] {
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

  const ids = new Set(people.map((p) => p.id));
  for (const p of people) {
    for (const lang of LANGUAGES) {
      if (/\d/.test(p.name[lang])) at(p, `name.${lang}`, 'no digits (R14)');
      if (/\d/.test(p.subtitle[lang])) at(p, `subtitle.${lang}`, 'no digits (R14)');
    }
    for (const id of twice(p.lessons)) at(p, 'lessons', `${id} twice`);
    for (const id of p.lessons) {
      const langs = lessons.get(id);
      for (const lang of LANGUAGES) {
        if (!langs?.has(lang)) at(p, 'lessons', `${id} has no ${lang} lesson`);
      }
    }
    for (const id of twice(p.related)) at(p, 'related', `${id} twice`);
    for (const id of p.related) {
      if (id === p.id) at(p, 'related', 'a person is not related to themselves');
      else if (!ids.has(id)) at(p, 'related', `unknown person ${id}`);
    }
  }
  return errors;
}

/**
 * D96 warnings: a person whose list starts with a course's first lesson. A brand-new user whose
 * very first lesson is that one, played from the person's page, gets that course added by sync
 * (D47), because the server can't tell where a lesson was played. Accepted for now; listed so it
 * is a choice. Only for a file `checkPeople` accepts.
 */
export function peopleWarnings(data: unknown, firstLessonIds: ReadonlySet<string>): string[] {
  const parsed = PeopleFileSchema.safeParse(data);
  if (!parsed.success) return [];
  return parsed.data.people.flatMap((p) => {
    const first = p.lessons[0];
    return first !== undefined && firstLessonIds.has(first)
      ? [
          `${PEOPLE_PATH} › ${p.id}.lessons: starts with ${first}, the first lesson of its course; a new user who starts here gets that course added (D47, D96)`,
        ]
      : [];
  });
}

/** The first lesson (level 1, position 1) of each course in `files`. */
export function firstLessonIds(files: readonly { path: string; data: unknown }[]): Set<string> {
  const out = new Set<string>();
  for (const f of files) {
    if (f.path.endsWith('/course.json') || typeof f.data !== 'object' || f.data === null) continue;
    const { id, level, position } = f.data as { id?: unknown; level?: unknown; position?: unknown };
    if (typeof id === 'string' && level === 1 && position === 1) out.add(id);
  }
  return out;
}

/** The lesson IDs of `files` (lesson files only) with the languages each exists in. */
export function lessonLanguages(
  files: readonly { path: string; data: unknown }[],
): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const f of files) {
    if (f.path.endsWith('/course.json') || typeof f.data !== 'object' || f.data === null) continue;
    const { id, lang } = f.data as { id?: unknown; lang?: unknown };
    if (typeof id !== 'string' || typeof lang !== 'string') continue;
    out.set(id, (out.get(id) ?? new Set()).add(lang));
  }
  return out;
}
