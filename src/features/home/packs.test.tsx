import { act, render, screen } from '@testing-library/react-native';

import { getLessons } from '@/content/loader';
import { fakeResult } from '@/state/testing';
import { fakeLesson } from '@/content/fixtures';
import type { ManifestEntry } from '@/content/packFormat';
import { LessonSchema } from '@/content/schema';
import { setClockForTests } from '@/lib/clock';
import { usePacks } from '@/state/packs';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';

import { HomeScreen } from './HomeScreen';

// The bundled lessons are drafts, shown in development builds (D27).
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

// The test course (development channel only, D69) has one level in course.json, so its level 2 is
// known only from the manifest. The real courses have more than one level.
const level2: ManifestEntry = {
  course: 'test-course',
  lang: 'en',
  level: 2,
  version: 1,
  sha256: 'a'.repeat(64),
  path: 'packs/test-course/en/level-2-aaaaaaaaaaaaaaaa.json',
  lessons: 1,
  bytes: 100,
  title: { hy: 'Երկրորդ մակարդակ', en: 'A made-up second level', ru: 'Придуманный второй уровень' },
};
const lesson = LessonSchema.parse(
  fakeLesson({ id: 'tst-2-01', course: 'test-course', level: 2, title: 'A made-up lesson two' }),
);

async function finishFirstLevel() {
  const lessons = getLessons(level2.course, 'en', 'development');
  if (!lessons.ok) throw new Error('bundle');
  await act(() => {
    useProgress.setState({
      results: lessons.value
        .filter((e) => e.lesson.level === 1)
        .map(({ lesson: l }) =>
          fakeResult({ clientResultId: l.id, courseId: l.course, lessonId: l.id }),
        ),
    });
  });
}

const home = () =>
  render(<HomeScreen onOpenLesson={() => {}} onOpenPractice={() => {}} onOpenCourses={() => {}} />);

describe('downloaded levels on the path (R22)', () => {
  beforeEach(() => {
    setClockForTests({
      now: () => new Date('2027-01-11T15:00:00Z'),
      timeZone: () => 'Asia/Yerevan',
    });
    useProgress.setState({ results: [] });
    useSettings.setState({
      ...DEFAULT_SETTINGS,
      onboardingDone: true,
      activeCourses: [
        { courseId: 'test-course', addedAt: '2027-01-11T08:00:00.000Z', active: true },
      ],
    });
  });
  afterEach(() => {
    usePacks.getState().apply([], []);
    setClockForTests(null);
  });

  it('R22: a level in the manifest but not downloaded yet says so, with its title', async () => {
    usePacks.getState().apply([], [level2]);
    await home();
    expect(screen.queryByText(/A made-up second level/)).toBeNull();
    expect(screen.queryByLabelText(/A made-up lesson two/)).toBeNull();
    expect(screen.queryByText("This level downloads when you're online.")).toBeNull();
    await finishFirstLevel();
    expect(screen.getByText("This level downloads when you're online.")).toBeOnTheScreen();
    expect(screen.getByText(/A made-up second level/)).toBeOnTheScreen();
  });

  it('R22: once its pack is installed, the level shows its lessons after level 1', async () => {
    usePacks.getState().apply([lesson], [level2]);
    await home();
    expect(screen.queryByText(/A made-up second level/)).toBeNull();
    expect(screen.queryByLabelText(/A made-up lesson two/)).toBeNull();
    expect(screen.queryByText("This level downloads when you're online.")).toBeNull();
    await finishFirstLevel();
    expect(screen.queryByText("This level downloads when you're online.")).toBeNull();
    expect(
      screen.getByLabelText(/Lesson 1, A made-up lesson two, current lesson/),
    ).toBeOnTheScreen();
  });
});
