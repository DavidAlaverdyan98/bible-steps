import { fireEvent, render, screen } from '@testing-library/react-native';

import { localDate } from '@/domain/time.ts';
import { setClockForTests } from '@/lib/clock';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { chooseHomeCourse } from '@/state/course';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { useServer } from '@/state/server';
import { fakeResult, fakeServerState } from '@/state/testing';

import { HomeScreen } from '../home/HomeScreen';
import { CoursesScreen } from './CoursesScreen';

jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

// Two made-up courses (never Scripture): Simple Bible with two lessons, Deeper Bible with one.
jest.mock('@/content/generated/bundled', () => {
  const { fakeCourse, fakeLesson } =
    jest.requireActual<typeof import('@/content/fixtures')>('@/content/fixtures');
  return {
    bundledCourses: [
      fakeCourse({
        id: 'simple-bible',
        code: 'sb',
        title: { hy: 'Պարզ', en: 'Simple Bible', ru: 'Библия просто' },
      }),
      fakeCourse({
        id: 'deeper-bible',
        code: 'db',
        order: 2,
        title: { hy: 'Խորը', en: 'Deeper Bible', ru: 'Библия глубже' },
        description: {
          hy: 'Նկարագրություն։',
          en: 'Books and background.',
          ru: 'Книги и контекст.',
        },
      }),
      fakeCourse({
        id: 'apologetics',
        code: 'ap',
        order: 3,
        title: { hy: 'Ապոլոգետիկա', en: 'Apologetics', ru: 'Апологетика' },
      }),
    ],
    bundledLessons: [
      fakeLesson({ id: 'sb-1-01', course: 'simple-bible', title: 'Fake lesson one' }),
      fakeLesson({ id: 'sb-1-02', course: 'simple-bible', position: 2, title: 'Fake lesson two' }),
      fakeLesson({ id: 'db-1-01', course: 'deeper-bible', title: 'Fake deeper lesson' }),
      fakeLesson({ id: 'ap-1-01', course: 'apologetics', title: 'Fake question lesson' }),
    ],
  };
});

const T1 = '2027-01-01T10:00:00.000Z';
/** A lesson finished today (11 Jan 2027 in Yerevan), 4 minutes. */
const today = (courseId: string, lessonId: string) =>
  fakeResult({
    clientResultId: `id-${lessonId}`,
    courseId,
    lessonId,
    localDate: localDate('2027-01-11'),
  });
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const active = () =>
  useSettings
    .getState()
    .activeCourses.filter((c) => c.active)
    .map((c) => c.courseId);

beforeAll(() =>
  setClockForTests({ now: () => new Date('2027-01-11T15:00:00Z'), timeZone: () => 'Asia/Yerevan' }),
);
afterAll(() => setClockForTests(null));

beforeEach(() => {
  useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true });
  useProgress.setState({ results: [] });
  useAccount.setState({ ...SIGNED_OUT });
  useServer.getState().resetAll();
});

describe('Courses (S14)', () => {
  it('R2, R3, R6: every course can be added, as many as you like', async () => {
    await render(<CoursesScreen onOpenCourse={() => {}} onOpenPeople={() => undefined} />);
    expect(screen.getByText('Books and background.')).toBeOnTheScreen();
    await press('Add Simple Bible');
    await press('Add Deeper Bible');
    expect(active()).toEqual(['simple-bible', 'deeper-bible']);
    expect(screen.getByRole('button', { name: 'Continue Deeper Bible' })).toBeOnTheScreen();
    await press('Add Apologetics');
    await press('Add TEST – do not ship');
    expect(active()).toHaveLength(4);
    expect(screen.queryByText('Add a course')).toBeNull();
  });

  it('R6, R7, R9: an unlimited shared goal and one badge following Home’s choice', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    useSettings.getState().addCourse('deeper-bible', '2027-01-02T10:00:00Z');
    chooseHomeCourse('simple-bible');
    await render(<CoursesScreen onOpenCourse={jest.fn()} onOpenPeople={() => undefined} />);
    expect(
      screen.getByText('Learn as many courses as you like. Your daily goal is shared.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'My courses' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Add a course' })).toBeOnTheScreen();
    expect(screen.getByText('Learning now')).toBeOnTheScreen();
    expect(screen.getByLabelText('Simple Bible, learning now')).toBeOnTheScreen();
    expect(screen.getByText('0 of 2 lamps lit')).toBeOnTheScreen();
    expect(screen.getAllByText('Level 1')).toHaveLength(2);
    await press('Remove Simple Bible from my courses');
    expect(screen.getByLabelText('Deeper Bible, learning now')).toBeOnTheScreen();
  });

  it('R5: removing and adding again keeps the progress', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    useProgress.setState({
      results: [fakeResult({ courseId: 'simple-bible', lessonId: 'sb-1-01' })],
    });
    const onOpenCourse = jest.fn();
    await render(<CoursesScreen onOpenCourse={onOpenCourse} onOpenPeople={() => undefined} />);
    expect(screen.getByText('1 of 2 lamps lit')).toBeOnTheScreen();
    await press('Continue Simple Bible');
    expect(onOpenCourse).toHaveBeenCalledWith('simple-bible');

    const remove = screen.getByRole('button', { name: 'Remove Simple Bible from my courses' });
    expect(remove.props.accessibilityHint).toBe('Your progress is kept.');
    await press('Remove Simple Bible from my courses');
    expect(active()).toEqual([]);
    expect(screen.getByText('1 of 2 lamps lit')).toBeOnTheScreen();
    await press('Add Simple Bible');
    expect(active()).toEqual(['simple-bible']);
    expect(screen.getByText('1 of 2 lamps lit')).toBeOnTheScreen();
    expect(useProgress.getState().results).toHaveLength(1);
  });
});

describe('switching course on Home (S04)', () => {
  it('R9: Home shows the suggested course and switches to another active one', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    useSettings.getState().addCourse('deeper-bible', '2027-01-02T10:00:00.000Z');
    await render(
      <HomeScreen onOpenLesson={() => {}} onOpenPractice={() => {}} onOpenCourses={() => {}} />,
    );
    // Nothing done today: the tie goes to the most recently added course (D14).
    expect(screen.getByRole('button', { name: 'Continue: Fake deeper lesson' })).toBeOnTheScreen();
    await press('Deeper Bible. Switch course');
    expect(screen.getByRole('header', { name: 'Your courses' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Deeper Bible, shown now' })).toBeOnTheScreen();
    await press('Simple Bible');
    expect(screen.getByRole('button', { name: 'Continue: Fake lesson one' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Simple Bible. Switch course' })).toBeOnTheScreen();
  });

  it('R7, R9, D14: with two courses, the least done today is suggested, with its share', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    useSettings.getState().addCourse('deeper-bible', '2027-01-02T10:00:00.000Z');
    useProgress.setState({ results: [today('deeper-bible', 'db-1-01')] });
    await render(
      <HomeScreen onOpenLesson={() => {}} onOpenPractice={() => {}} onOpenCourses={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Simple Bible. Switch course' })).toBeOnTheScreen();
    expect(screen.getByText('About 5 min of Simple Bible today')).toBeOnTheScreen();
  });

  it('R7, R9, D14: with three courses, the remainder goes to the most recently added', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    useSettings.getState().addCourse('apologetics', '2027-01-02T10:00:00.000Z');
    useSettings.getState().addCourse('deeper-bible', '2027-01-03T10:00:00.000Z');
    useProgress.setState({
      results: [today('simple-bible', 'sb-1-01'), today('apologetics', 'ap-1-01')],
    });
    await render(
      <HomeScreen onOpenLesson={() => {}} onOpenPractice={() => {}} onOpenCourses={() => {}} />,
    );
    // 10 minutes: 3, 3 and 4 for Deeper Bible, the newest and least done today.
    expect(screen.getByText('About 4 min of Deeper Bible today')).toBeOnTheScreen();
    await press('Deeper Bible. Switch course');
    const order = screen
      .getAllByRole('button')
      .map((b) => b.props.accessibilityLabel as string)
      .filter((l) => ['Deeper Bible, shown now', 'Simple Bible', 'Apologetics'].includes(l));
    expect(order).toEqual(['Deeper Bible, shown now', 'Simple Bible', 'Apologetics']);
    await press('Apologetics');
    expect(screen.getByText('About 3 min of Apologetics today')).toBeOnTheScreen();
  });

  it('R10, D14: one course shows no split; the goal stays the overall one', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    await render(
      <HomeScreen onOpenLesson={() => {}} onOpenPractice={() => {}} onOpenCourses={() => {}} />,
    );
    expect(screen.queryByText(/min of Simple Bible today/)).toBeNull();
    expect(screen.getByLabelText('0 of 10 min today')).toBeOnTheScreen();
  });

  it('R5: with every course removed, Home points to the catalog', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    useSettings.getState().removeCourse('simple-bible');
    const onOpenCourses = jest.fn();
    await render(
      <HomeScreen
        onOpenLesson={() => {}}
        onOpenPractice={() => {}}
        onOpenCourses={onOpenCourses}
      />,
    );
    expect(screen.getByText('Pick a course to keep learning.')).toBeOnTheScreen();
    await press('See courses');
    expect(onOpenCourses).toHaveBeenCalled();
  });
});

describe('a course opens on Home (D106)', () => {
  it('D106: Add on a course not in my courses adds it, then opens it on Home', async () => {
    const onOpenCourse = jest.fn();
    await render(<CoursesScreen onOpenCourse={onOpenCourse} onOpenPeople={() => undefined} />);
    await press('Add Deeper Bible');
    expect(active()).toEqual(['deeper-bible']);
    expect(onOpenCourse).toHaveBeenCalledWith('deeper-bible');
  });

  it('D106: tapping the card itself opens the course too, as its button does', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    const onOpenCourse = jest.fn();
    await render(<CoursesScreen onOpenCourse={onOpenCourse} onOpenPeople={() => undefined} />);
    await fireEvent.press(screen.getByTestId('course-card-simple-bible'));
    expect(onOpenCourse).toHaveBeenCalledWith('simple-bible');
    await fireEvent.press(screen.getByTestId('course-card-apologetics'));
    expect(onOpenCourse).toHaveBeenLastCalledWith('apologetics');
    expect(active()).toEqual(['simple-bible', 'apologetics']);
  });

  it('D106: Home shows the chosen course over the suggested one, at its current lesson', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    useSettings.getState().addCourse('deeper-bible', '2027-01-02T10:00:00.000Z');
    useProgress.setState({
      results: [fakeResult({ courseId: 'simple-bible', lessonId: 'sb-1-01' })],
    });
    // Nothing done today on either: Deeper Bible would be suggested (D14).
    chooseHomeCourse('simple-bible');
    await render(
      <HomeScreen onOpenLesson={() => {}} onOpenPractice={() => {}} onOpenCourses={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Simple Bible. Switch course' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue: Fake lesson two' })).toBeOnTheScreen();
  });

  it('D106: a chosen course that was removed gives way to the suggestion', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    useSettings.getState().addCourse('deeper-bible', '2027-01-02T10:00:00.000Z');
    chooseHomeCourse('simple-bible');
    useSettings.getState().removeCourse('simple-bible');
    await render(
      <HomeScreen onOpenLesson={() => {}} onOpenPractice={() => {}} onOpenCourses={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Deeper Bible. Switch course' })).toBeOnTheScreen();
  });

  it('R9, D106: the switcher’s choice is kept for the next start', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    useSettings.getState().addCourse('deeper-bible', '2027-01-02T10:00:00.000Z');
    await render(
      <HomeScreen onOpenLesson={() => {}} onOpenPractice={() => {}} onOpenCourses={() => {}} />,
    );
    await press('Deeper Bible. Switch course');
    await press('Simple Bible');
    expect(useSettings.getState().homeCourseId).toBe('simple-bible');
  });
});

it('R29: switching roads retains the official daily totals with no local results', async () => {
  useSettings.getState().addCourse('simple-bible', T1);
  useSettings.getState().addCourse('deeper-bible', '2027-01-02T10:00:00.000Z');
  useServer
    .getState()
    .saveSnapshot(
      fakeServerState({ todayMinutes: 6, streak: { current: 3, longest: 3 } }),
      '2027-01-11T15:00:00Z',
    );
  await render(
    <HomeScreen onOpenLesson={jest.fn()} onOpenPractice={jest.fn()} onOpenCourses={jest.fn()} />,
  );
  const totals = () => {
    expect(screen.getByLabelText('6 of 10 min today')).toBeOnTheScreen();
    expect(screen.getByLabelText('Streak: 3 days')).toBeOnTheScreen();
  };
  totals();
  await press('Deeper Bible. Switch course');
  await press('Simple Bible');
  expect(screen.getByText('Simple Bible')).toBeOnTheScreen();
  totals();
});
