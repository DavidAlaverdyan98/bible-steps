import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { personLessonStates } from '@/domain/people.ts';
import { lessonStates } from '@/domain/unlock.ts';

import { jsonPaths, readJsonFiles } from '../../scripts/content-files';
import { PeopleFileSchema, PEOPLE_PATH } from './people';
import { LessonSchema } from './schema';

/* D96 against the real content: the lessons in content/courses and content/people.json. */

const root = join(__dirname, '..', '..');
const people = PeopleFileSchema.parse(JSON.parse(readFileSync(join(root, PEOPLE_PATH), 'utf8')));
const simpleBible = readJsonFiles(jsonPaths('content/courses/simple-bible/en'))
  .files.filter((f) => !f.path.endsWith('/course.json'))
  .map((f) => LessonSchema.parse(f.data))
  .sort((a, b) => a.level - b.level || a.position - b.position)
  .map((l) => l.id);

describe('D96 with the real lessons', () => {
  it("D96: a new user finishes David's first lesson (sb-25-01) from David's page", () => {
    const david = people.people.find((p) => p.id === 'david');
    if (!david) throw new Error('David is missing');
    expect(david.lessons.slice(0, 2)).toEqual(['sb-25-01', 'sb-25-02']);
    const done = ['sb-25-01'];

    // The Simple Bible road: only lesson 1 (current) and sb-25-01 (done) are open.
    const road = lessonStates(simpleBible, done);
    expect(simpleBible).toHaveLength(250);
    expect(road.filter((s) => s.state !== 'locked')).toEqual([
      { id: 'sb-1-01', state: 'current' },
      { id: 'sb-25-01', state: 'done' },
    ]);

    // David's page: his second lesson is open, the rest are locked.
    const page = personLessonStates(david.lessons, done);
    expect(page.slice(0, 3)).toEqual([
      { id: 'sb-25-01', state: 'done' },
      { id: 'sb-25-02', state: 'current' },
      { id: 'sb-25-03', state: 'locked' },
    ]);
    expect(page.filter((s) => s.state === 'current')).toHaveLength(1);
  });
});
