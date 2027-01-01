import { checkPeopleImport, checkZipEntries } from './peopleImport';

const lesson = (
  id: string,
  lang: string,
  level: number,
  position: number,
  course = 'bible-people',
) => ({
  path: `content/courses/${course}/${lang}/level-${level}/${id}.json`,
  data: { id, lang, course, level, position },
});
const person = (lessons: string[]) => ({
  id: 'noah',
  order: 2,
  name: { en: 'Noah', hy: 'Նոյ', ru: 'Ной' },
  subtitle: { en: 'He built the ark', hy: 'Նա կառուցեց տապանը', ru: 'Он построил ковчег' },
  icon: 'ark',
  lessons,
  related: [],
});
const people = (...ps: unknown[]) => ({ version: 1, people: ps });

describe('People of the Bible import (D98)', () => {
  it('D98: a zip holds people.json and the bible-people folder only', () => {
    const good = [
      'content/',
      'content/courses/',
      'content/courses/bible-people/',
      'content/courses/bible-people/course.json',
      'content/courses/bible-people/en/level-2/pp-2-01.json',
      'people.json',
    ];
    expect(checkZipEntries(good)).toEqual([]);
    expect(
      checkZipEntries([
        ...good,
        'content/courses/simple-bible/en/level-1/sb-1-01.json',
        '../x.json',
      ]),
    ).toEqual([
      'content/courses/simple-bible/en/level-1/sb-1-01.json: only people.json and content/courses/bible-people/ may be in the zip',
      '../x.json: not a plain relative path',
    ]);
    expect(checkZipEntries(['people.json'])).toEqual([
      'the zip has no content/courses/bible-people/course.json',
    ]);
  });

  it('D98, D99: lessons sit where they say, and people.json matches them in hy, en and ru', () => {
    const files = [
      lesson('pp-2-01', 'en', 2, 1),
      lesson('pp-2-01', 'hy', 2, 1),
      lesson('pp-2-01', 'ru', 2, 1),
    ];
    expect(checkPeopleImport(people(person(['pp-2-01'])), files)).toEqual([]);
    // A person without lessons yet is fine: the app hides them.
    expect(checkPeopleImport(people(person([])), [])).toEqual([]);
    const moved = { ...files[0]!, path: 'content/courses/bible-people/en/level-3/pp-2-01.json' };
    expect(checkPeopleImport(people(person(['pp-2-01'])), [moved, files[1]!, files[2]!])).toContain(
      `${moved.path}: should be at content/courses/bible-people/en/level-2/pp-2-01.json`,
    );
    expect(checkPeopleImport(people(person(['pp-2-01'])), files.slice(0, 2))).toContain(
      'content/people.json › noah.lessons: pp-2-01 has no ru lesson',
    );
    expect(checkPeopleImport(people(person(['pp-2-01'])), files.slice(0, 1))).toContain(
      'content/people.json › noah.lessons: pp-2-01 has no hy lesson',
    );
  });
});
