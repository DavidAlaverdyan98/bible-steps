import { render, screen } from '@testing-library/react-native';
import { View } from 'react-native';

import { fakeCourse, fakeLesson } from '@/content/fixtures';
import { CourseSchema, LessonSchema } from '@/content/schema';
import type { LessonWithState } from '@/state/selectors';

import { CoursePath } from './CoursePath';
import { roadRows } from './roadRows';

const course = CourseSchema.parse(fakeCourse());
const lesson = LessonSchema.parse(fakeLesson());
function item(position: number, state: LessonWithState['state'], level = 1): LessonWithState {
  return {
    state,
    entry: {
      isDraft: true,
      isFallbackLanguage: false,
      lesson: { ...lesson, position, level, id: 'sample-' + level + '-' + position },
    },
  };
}

it('R4: each sunrise precedes its reversed level and the light stops at the current lamp', () => {
  const rows = roadRows(
    course,
    'en',
    [item(1, 'done'), item(2, 'current'), item(3, 'locked'), item(1, 'locked', 2)],
    [],
    320,
    88,
  );
  expect(rows).toMatchObject([
    { kind: 'level', level: 2, lit: 0 },
    { number: 1, state: 'locked' },
    { kind: 'level', level: 1, next: 2, lit: 1 },
    { number: 3, behind: false, ahead: false, last: true },
    { number: 2, behind: true, ahead: false },
    { number: 1, behind: true, ahead: true },
  ]);
});

it('R22: manifest-only levels have one waiting banner even with two languages', () => {
  const pack = {
    course: course.id,
    level: 2,
    version: 1,
    title: { en: 'Two', hy: 'Երկու' },
    path: '',
    lessons: 5,
    bytes: 1,
    sha256: '',
  };
  const rows = roadRows(
    course,
    'hy',
    [item(1, 'done')],
    [
      { ...pack, lang: 'en' },
      { ...pack, lang: 'hy' },
    ],
    320,
    88,
  );
  expect(rows).toHaveLength(3);
  expect(rows[0]).toMatchObject({ waiting: true, title: 'Երկու' });
  expect(rows[1]).toMatchObject({ complete: true, next: 2 });
});

it('S05: a long course mounts only a window of lamps', async () => {
  const lessons = Array.from({ length: 300 }, (_, i) =>
    item(i + 1, i === 0 ? 'current' : 'locked'),
  );
  await render(
    <CoursePath
      course={course}
      lang="en"
      lessons={lessons}
      header={<View />}
      onStone={jest.fn()}
      onOpen={jest.fn()}
    />,
  );
  const lamps = screen.getAllByRole('button', { name: /^Lesson / });
  expect(lamps.length).toBeLessThan(30);
});
