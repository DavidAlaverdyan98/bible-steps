import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { jsonPaths, readJsonFiles } from '../../scripts/content-files';
import { checkPeople, lessonLanguages, PEOPLE_PATH, type PeopleFile } from './people';

const both = new Set(['en', 'hy']);
const lessons = new Map([
  ['sb-1-01', both],
  ['sb-1-02', both],
  ['db-1-01', new Set(['en'])],
]);

const person = (over: Partial<PeopleFile['people'][number]> = {}) => ({
  id: 'noah',
  order: 1,
  name: { en: 'Noah', hy: 'Նոյ' },
  subtitle: { en: 'The ark', hy: 'Տապանը' },
  icon: 'ark',
  lessons: ['sb-1-01', 'sb-1-02'],
  related: [],
  ...over,
});
const file = (...people: unknown[]) => ({ version: 1, people });

describe('people.json checks', () => {
  it('D96: a good file has no problems', () => {
    expect(checkPeople(file(person()), lessons)).toEqual([]);
  });

  it('D96: every lesson must exist in hy and en', () => {
    expect(checkPeople(file(person({ lessons: ['sb-1-01', 'sb-9-01', 'db-1-01'] })), lessons))
      .toEqual([
        `${PEOPLE_PATH} › noah.lessons: sb-9-01 has no en lesson`,
        `${PEOPLE_PATH} › noah.lessons: sb-9-01 has no hy lesson`,
        `${PEOPLE_PATH} › noah.lessons: db-1-01 has no hy lesson`,
      ]);
  });

  it('D96: no duplicate people, orders, icons, lessons or related people', () => {
    const errors = checkPeople(
      file(
        person({ lessons: ['sb-1-01', 'sb-1-01'], related: ['noah2', 'noah2'] }),
        person({ id: 'noah2' }),
      ),
      lessons,
    );
    expect(errors).toEqual([
      `${PEOPLE_PATH}: order 1 twice`,
      `${PEOPLE_PATH}: icon ark twice`,
      `${PEOPLE_PATH} › noah.lessons: sb-1-01 twice`,
      `${PEOPLE_PATH} › noah.related: noah2 twice`,
    ]);
    expect(checkPeople(file(person(), person({ icon: 'x', order: 2 })), lessons)).toEqual([
      `${PEOPLE_PATH}: id noah twice`,
    ]);
  });

  it('D96: every related person exists and is someone else', () => {
    expect(checkPeople(file(person({ related: ['moses', 'noah'] })), lessons)).toEqual([
      `${PEOPLE_PATH} › noah.related: unknown person moses`,
      `${PEOPLE_PATH} › noah.related: a person is not related to themselves`,
    ]);
  });

  it('D96: names and subtitles are needed in hy and en', () => {
    const errors = checkPeople(
      file(person({ name: { en: 'Noah', hy: '' } }), { ...person({ id: 'x', icon: 'y', order: 2 }), subtitle: { en: 'S' } }),
      lessons,
    );
    expect(errors).toHaveLength(2);
    expect(errors.join('\n')).toMatch(/name\.hy/);
    expect(errors.join('\n')).toMatch(/subtitle\.hy/);
  });

  it('R14: names and subtitles never carry numbers', () => {
    expect(checkPeople(file(person({ subtitle: { en: 'Genesis 6', hy: 'Տապանը' } })), lessons))
      .toEqual([`${PEOPLE_PATH} › noah.subtitle.en: no digits (R14)`]);
  });

  it('D96: a file of the wrong shape is refused', () => {
    expect(checkPeople({ version: 2, people: [] }, lessons).length).toBeGreaterThan(0);
    expect(checkPeople(file({ ...person(), extra: true }), lessons).length).toBeGreaterThan(0);
  });

  it('D96: the real content/people.json matches the lessons in content/courses', () => {
    const root = join(__dirname, '..', '..');
    const data: unknown = JSON.parse(readFileSync(join(root, PEOPLE_PATH), 'utf8'));
    const { files } = readJsonFiles(jsonPaths('content/courses'));
    expect(checkPeople(data, lessonLanguages(files))).toEqual([]);
  });
});
