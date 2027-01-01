import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { jsonPaths, readJsonFiles } from '../../scripts/content-files';
import { checkPeople, lessonPlaces, PEOPLE_PATH, type LessonPlace, type PeopleFile } from './people';

/* Two sample people for the checks (D98): Adam and Eve (level 1, two lessons) and Noah (level 2,
   one lesson). The real people.json comes with its lessons. */

const allLangs = new Set(['hy', 'en', 'ru']);
const place = (level: number, position: number, course = 'bible-people'): LessonPlace => ({
  course,
  level,
  position,
  langs: allLangs,
});
const lessons = new Map<string, LessonPlace>([
  ['pp-1-01', place(1, 1)],
  ['pp-1-02', place(1, 2)],
  ['pp-2-01', place(2, 1)],
  ['sb-1-01', place(1, 1, 'simple-bible')],
]);

type Person = PeopleFile['people'][number];
const adam = (over: Partial<Person> = {}): Person => ({
  id: 'adam-and-eve',
  order: 1,
  name: { en: 'Adam and Eve', hy: 'Ադամ և Եվա', ru: 'Адам и Ева' },
  subtitle: { en: 'The first people', hy: 'Առաջին մարդիկ', ru: 'Первые люди' },
  icon: 'leaf',
  lessons: ['pp-1-01', 'pp-1-02'],
  related: ['noah'],
  ...over,
});
const noah = (over: Partial<Person> = {}): Person => ({
  id: 'noah',
  order: 2,
  name: { en: 'Noah', hy: 'Նոյ', ru: 'Ной' },
  subtitle: { en: 'He built the ark', hy: 'Նա կառուցեց տապանը', ru: 'Он построил ковчег' },
  icon: 'ark',
  lessons: ['pp-2-01'],
  related: [],
  ...over,
});
const file = (...people: unknown[]) => ({ version: 1, people });
const check = (...people: unknown[]) => checkPeople(file(...people), lessons);

describe('people.json checks (D98)', () => {
  it('D98: a good file has no problems; an empty one too (no people until their lessons come)', () => {
    expect(check(adam(), noah())).toEqual([]);
    expect(checkPeople(file(), new Map())).toEqual([]);
  });

  it('D98: no person uses a Simple Bible or Deeper Bible lesson', () => {
    expect(check(adam({ lessons: ['pp-1-01', 'pp-1-02', 'sb-1-01'] }), noah())).toContain(
      `${PEOPLE_PATH} › adam-and-eve.lessons: sb-1-01 is not a People of the Bible lesson (only pp- lessons)`,
    );
  });

  it('D98: every pp- lesson belongs to exactly one person', () => {
    expect(check(adam(), noah({ lessons: ['pp-2-01', 'pp-1-02'] }))).toContain(
      `${PEOPLE_PATH}: pp-1-02 belongs to more than one person`,
    );
    expect(check(adam({ lessons: ['pp-1-01'] }), noah())).toContain(
      `${PEOPLE_PATH}: pp-1-02 belongs to no person`,
    );
  });

  it("D98, D99: a person lists exactly their level's lessons, in order, each in hy, en and ru", () => {
    expect(check(adam({ lessons: ['pp-1-02', 'pp-1-01'] }), noah())).toContain(
      `${PEOPLE_PATH} › adam-and-eve.lessons: must be the lessons of level 1 in order: pp-1-01, pp-1-02`,
    );
    expect(check(adam(), noah({ order: 3 }))).toContain(
      `${PEOPLE_PATH} › noah.lessons: pp-2-01 is in bible-people level 2, not bible-people level 3`,
    );
    const twoLangs = new Map([
      ...lessons,
      ['pp-2-01', { ...place(2, 1), langs: new Set(['en', 'hy']) }],
    ]);
    expect(checkPeople(file(adam(), noah()), twoLangs)).toContain(
      `${PEOPLE_PATH} › noah.lessons: pp-2-01 has no ru lesson`,
    );
    const oneLanguage = new Map([
      ...lessons,
      ['pp-2-01', { ...place(2, 1), langs: new Set(['en']) }],
    ]);
    expect(checkPeople(file(adam(), noah()), oneLanguage)).toEqual(
      expect.arrayContaining([
        `${PEOPLE_PATH} › noah.lessons: pp-2-01 has no hy lesson`,
        `${PEOPLE_PATH} › noah.lessons: pp-2-01 has no ru lesson`,
      ]),
    );
  });

  it('D98: ids, orders and icons are unique; related people exist; no digits in names (R14)', () => {
    const errors = check(
      adam({ related: ['noah', 'moses', 'adam-and-eve'] }),
      noah({ icon: 'leaf', name: { en: 'Noah 2', hy: 'Նոյ', ru: 'Ной 3' } }),
    );
    expect(errors).toEqual(
      expect.arrayContaining([
        `${PEOPLE_PATH}: icon leaf twice`,
        `${PEOPLE_PATH} › adam-and-eve.related: unknown person moses`,
        `${PEOPLE_PATH} › adam-and-eve.related: a person is not related to themselves`,
        `${PEOPLE_PATH} › noah.name.en: no digits (R14)`,
        `${PEOPLE_PATH} › noah.name.ru: no digits (R14)`,
      ]),
    );
  });

  it('D98: lessonPlaces reads course, level, position and languages from the lesson files', () => {
    const files = [
      { path: 'a/hy/pp-1-01.json', data: { id: 'pp-1-01', lang: 'hy', course: 'bible-people', level: 1, position: 1 } },
      { path: 'a/en/pp-1-01.json', data: { id: 'pp-1-01', lang: 'en', course: 'bible-people', level: 1, position: 1 } },
      { path: 'a/ru/pp-1-01.json', data: { id: 'pp-1-01', lang: 'ru', course: 'bible-people', level: 1, position: 1 } },
      { path: 'a/course.json', data: { id: 'bible-people' } },
    ];
    expect(lessonPlaces(files)).toEqual(new Map([['pp-1-01', place(1, 1)]]));
  });

  it('D98: the real content/people.json passes against the real lessons', () => {
    const data: unknown = JSON.parse(readFileSync(join(__dirname, '..', '..', PEOPLE_PATH), 'utf8'));
    const read = readJsonFiles(jsonPaths('content/courses'));
    expect(checkPeople(data, lessonPlaces(read.files))).toEqual([]);
  });
});
