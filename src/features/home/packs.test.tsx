import { render, screen } from '@testing-library/react-native';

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

// Deeper Bible has one level in course.json, so its level 2 is known only from the manifest.
const level2: ManifestEntry = {
  course: 'deeper-bible',
  lang: 'en',
  level: 2,
  version: 1,
  sha256: 'a'.repeat(64),
  path: 'packs/deeper-bible/en/level-2-aaaaaaaaaaaaaaaa.json',
  lessons: 1,
  bytes: 100,
  title: { hy: 'Երկրորդ մակարդակ', en: 'A made-up second level' },
};
const lesson = LessonSchema.parse(
  fakeLesson({ id: 'db-2-01', course: 'deeper-bible', level: 2, title: 'A made-up lesson two' }),
);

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
        { courseId: 'deeper-bible', addedAt: '2027-01-11T08:00:00.000Z', active: true },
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
    expect(screen.getByText("This level downloads when you're online.")).toBeOnTheScreen();
    expect(screen.getByText(/A made-up second level/)).toBeOnTheScreen();
  });

  it('R22: once its pack is installed, the level shows its lessons after level 1', async () => {
    usePacks.getState().apply([lesson], [level2]);
    await home();
    expect(screen.queryByText("This level downloads when you're online.")).toBeNull();
    expect(screen.getByLabelText(/A made-up lesson two/)).toBeOnTheScreen();
  });
});
