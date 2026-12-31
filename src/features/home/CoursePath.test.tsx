import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, FlatList, View } from 'react-native';

import { fakeCourse, fakeLesson } from '@/content/fixtures';
import { CourseSchema, LessonSchema } from '@/content/schema';
import { moments } from '@/lib/moments';
import type { LessonWithState } from '@/state/selectors';

import { useReducedMotion } from 'react-native-reanimated';
import { motion, roadSizes, maxFontSizeMultiplier } from '@/ui/tokens';
import { useRoadReveal } from './useRoadReveal';
import { CoursePath, roadEnd, roadOffset } from './CoursePath';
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

it('R4: future roads stay hidden and the light stops at the current lamp', () => {
  const rows = roadRows(
    course,
    'en',
    [item(1, 'done'), item(2, 'current'), item(3, 'locked'), item(1, 'locked', 2)],
    [],
    320,
    88,
  );
  expect(rows).toMatchObject([
    { kind: 'level', level: 1, next: 2, lit: 1, total: 3 },
    { number: 3, behind: false, ahead: false, last: true },
    { number: 2, behind: true, ahead: false },
    { number: 1, behind: true, ahead: true },
  ]);
});

describe('D95: "Show all levels" (development builds)', () => {
  const lessons = [
    item(1, 'done'),
    item(2, 'current'),
    item(1, 'locked', 2),
    item(2, 'locked', 2),
    item(1, 'locked', 3),
  ];

  it('D95: on, every level shows, and locked lamps stay locked', () => {
    const rows = roadRows(course, 'en', lessons, [], 320, 88, true);
    expect(rows.filter((r) => r.kind === 'level').map((r) => r.level)).toEqual([3, 2, 1]);
    expect(rows.filter((r) => r.kind === 'lamp').map((r) => r.state)).toEqual([
      'locked',
      'locked',
      'locked',
      'current',
      'done',
    ]);
  });

  it('D95: off, the road is exactly the designed one: later levels hidden', () => {
    const off = roadRows(course, 'en', lessons, [], 320, 88, false);
    expect(off).toEqual(roadRows(course, 'en', lessons, [], 320, 88));
    expect(off.filter((r) => r.kind === 'level').map((r) => r.level)).toEqual([1]);
  });
});

it('R22: manifest-only levels have one waiting banner even with several languages', () => {
  const pack = {
    course: course.id,
    level: 2,
    version: 1,
    title: { en: 'Two', hy: 'Երկու', ru: 'Два' },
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
      { ...pack, lang: 'ru' },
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

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: jest.fn(() => false),
}));

it.each([true, false])('D67: reveal the next road once, reduced motion %s', async (reduced) => {
  jest.useFakeTimers();
  const unlock = jest.spyOn(moments, 'unlock');
  jest.mocked(useReducedMotion).mockReturnValue(reduced);
  try {
    const path = (done: boolean) => (
      <CoursePath
        course={course}
        lang="en"
        header={<View />}
        onStone={jest.fn()}
        onOpen={jest.fn()}
        lessons={[
          item(1, done ? 'done' : 'current'),
          item(1, done ? 'current' : 'locked', 2),
          item(1, 'locked', 3),
        ]}
      />
    );
    const view = await render(path(false));
    expect(screen.getAllByRole('header')).toHaveLength(1);
    await act(() => useRoadReveal.setState({ pending: { courseId: course.id, level: 1 } }));
    await view.rerender(path(true));
    expect(screen.getAllByRole('header')).toHaveLength(reduced ? 2 : 1);
    await act(() => {
      jest.advanceTimersByTime(motion.progress);
    });
    expect(screen.getAllByRole('header')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /current lesson/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /done/ })).toBeEnabled();
    expect(screen.getAllByText('Level 3')).toHaveLength(1);
    await view.rerender(path(true));
    expect(useRoadReveal.getState().pending).toBeNull();
    expect(unlock).toHaveBeenCalledTimes(1);
    await view.unmount();
  } finally {
    unlock.mockRestore();
    jest.mocked(useReducedMotion).mockReturnValue(false);
    jest.useRealTimers();
  }
});

it('R4: completed levels stay below a single final finish', () => {
  const rows = roadRows(course, 'en', [item(1, 'done'), item(1, 'done', 2)], [], 320, 88);
  expect(rows).toMatchObject([
    { kind: 'level', level: 2, complete: true, next: undefined },
    { state: 'done' },
    { level: 1, complete: true },
    { state: 'done' },
  ]);
});

it('D16: measures the header, banner and content before centring a distant lamp', () => {
  // A long road: lamp 300 has another 300 below it, so it can be centred.
  const content = 260 + 180 + 600 * 88 + roadEnd;
  expect(roadOffset(1, 0, 88, 260, 180, content)).toBeNull();
  expect(roadOffset(1, 600, 88, 260, 0, content)).toBeNull();
  expect(roadOffset(1, 600, 88, 260, 180, 0)).toBeNull();
  expect(roadOffset(300, 600, 88, 260, 180, content)).toBe(260 + 180 + 299 * 88 + 44 - 300);
  expect(roadOffset(1, 600, 176, 260, 280, content)).toBe(260 + 280 + 88 - 300);
});

it.each([
  [500, 260 + 180 + 5 * 88 + roadEnd - 500],
  // A screen taller than the whole road: nothing to scroll.
  [1000, 0],
])('S05: on a %i dp screen the first lesson never scrolls past the end of the road', (h, end) => {
  const content = 260 + 180 + 5 * 88 + roadEnd;
  expect(roadOffset(5, h, 88, 260, 180, content)).toBe(end);
});

it('D37: centres the highest unlock on open, restored progress and a course switch, respecting drag and reduced motion', async () => {
  const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
  jest.mocked(useReducedMotion).mockReturnValue(true);
  try {
    const path = (id: string, done: number) => (
      <CoursePath
        key={id}
        course={{ ...course, id }}
        lang="en"
        header={<View />}
        onStone={jest.fn()}
        onOpen={jest.fn()}
        lessons={Array.from({ length: 5 }, (_, i) =>
          item(i + 1, i < done ? 'done' : i === done ? 'current' : 'locked'),
        )}
      />
    );
    const measure = async () => {
      for (const [name, height] of [
        ['course-road', 600],
        ['road-header', 260],
        ['road-banner', 180],
      ] as const) {
        await fireEvent(screen.getByTestId(name), 'layout', {
          nativeEvent: { layout: { width: 320, height, x: 0, y: 0 } },
        });
      }
      await fireEvent(screen.getByTestId('course-road'), 'contentSizeChange', 320, content);
    };
    const row = Math.ceil(
      roadSizes.row *
        Math.min(maxFontSizeMultiplier, Math.max(1, Dimensions.get('window').fontScale)),
    );
    // Header, banner, five lamps and the small end below lesson 1.
    const content = 260 + 180 + 5 * row + roadEnd;
    const centre = (lamps: number) => Math.min(140 + lamps * row, content - 600);
    const view = await render(path('a', 0));
    expect(scroll).not.toHaveBeenCalled();
    await measure();
    expect(scroll).toHaveBeenLastCalledWith({ offset: centre(4.5), animated: false });
    await view.rerender(path('a', 3));
    expect(scroll).toHaveBeenLastCalledWith({ offset: centre(1.5), animated: false });
    await fireEvent(screen.getByTestId('course-road'), 'scrollBeginDrag', { nativeEvent: {} });
    scroll.mockClear();
    await view.rerender(path('a', 4));
    expect(scroll).not.toHaveBeenCalled();
    await view.rerender(path('b', 2));
    await measure();
    expect(scroll).toHaveBeenLastCalledWith({ offset: centre(2.5), animated: false });
  } finally {
    scroll.mockRestore();
    jest.mocked(useReducedMotion).mockReturnValue(false);
  }
});

it.each([500, 900])(
  'S05, R4: on a %i dp screen the road ends just below lesson 1 and hidden levels add nothing',
  async (viewport) => {
    const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
    jest.mocked(useReducedMotion).mockReturnValue(true);
    try {
      await render(
        <CoursePath
          course={course}
          lang="en"
          header={<View />}
          onStone={jest.fn()}
          onOpen={jest.fn()}
          lessons={[
            ...Array.from({ length: 5 }, (_, i) => item(i + 1, i === 0 ? 'current' : 'locked')),
            item(1, 'locked', 2),
            item(2, 'locked', 2),
            item(1, 'locked', 3),
          ]}
        />,
      );
      // Only level 1 is on the road: one banner and its five lamps, no later levels.
      expect(screen.getAllByRole('header')).toHaveLength(1);
      expect(screen.getAllByRole('button', { name: /^Lesson / })).toHaveLength(5);
      expect(screen.getByTestId('road-end')).toHaveStyle({ height: roadEnd });
      for (const [name, height] of [
        ['course-road', viewport],
        ['road-header', 260],
        ['road-banner', 180],
      ] as const) {
        await fireEvent(screen.getByTestId(name), 'layout', {
          nativeEvent: { layout: { width: 320, height, x: 0, y: 0 } },
        });
      }
      const row = Math.ceil(
        roadSizes.row *
          Math.min(maxFontSizeMultiplier, Math.max(1, Dimensions.get('window').fontScale)),
      );
      const content = 260 + 180 + 5 * row + roadEnd;
      // The scroll waits for the content height, so it never aims past the end.
      expect(scroll).not.toHaveBeenCalled();
      await fireEvent(screen.getByTestId('course-road'), 'contentSizeChange', 320, content);
      // At most, the end of the road meets the bottom of the screen: never empty sky below it.
      expect(scroll).toHaveBeenLastCalledWith({
        offset: Math.max(0, content - viewport),
        animated: false,
      });
      expect(screen.getByTestId('road-end')).toHaveStyle({ height: roadEnd });
    } finally {
      scroll.mockRestore();
      jest.mocked(useReducedMotion).mockReturnValue(false);
    }
  },
);
