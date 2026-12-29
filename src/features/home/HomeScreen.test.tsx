import { fireEvent, render, screen } from '@testing-library/react-native';

import { env } from '@/config/env';
import { getLessons } from '@/content/loader';
import { localDate } from '@/domain/time.ts';
import { setClockForTests } from '@/lib/clock';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { useServer } from '@/state/server';
import { fakeResult, fakeServerState } from '@/state/testing';

import { HomeScreen } from './HomeScreen';

// The bundled lessons are drafts, shown in development builds (D27).
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

const lessons = (() => {
  const r = getLessons('simple-bible', 'en', 'development');
  if (!r.ok) throw new Error('bundle');
  return r.value.map((e) => e.lesson);
})();
const title = (i: number) => lessons[i]?.title ?? '';

/** Lessons finished today (11 Jan 2027, Yerevan), 4 minutes each. */
function finishedToday(count: number) {
  useProgress.setState({
    results: lessons.slice(0, count).map((l, i) =>
      fakeResult({
        clientResultId: `id-${i}`,
        lessonId: l.id,
        localDate: localDate('2027-01-11'),
      }),
    ),
  });
}

async function home() {
  const onOpenLesson = jest.fn();
  await render(
    <HomeScreen onOpenLesson={onOpenLesson} onOpenPractice={() => {}} onOpenCourses={() => {}} />,
  );
  return onOpenLesson;
}

describe('Home', () => {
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
        { courseId: 'simple-bible', addedAt: '2027-01-11T08:00:00.000Z', active: true },
      ],
    });
  });
  afterEach(() => {
    setClockForTests(null);
    env.contentChannel = 'development';
  });

  it('R4, R8: a new user sees the course, an empty ring and the first lesson', async () => {
    const open = await home();
    expect(screen.getByText('Simple Bible')).toBeOnTheScreen();
    expect(screen.getByText('Your first step is waiting.')).toBeOnTheScreen();
    expect(screen.getByLabelText('0 of 10 min today')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: `Continue: ${title(0)}` }));
    expect(open).toHaveBeenCalledWith(lessons[0]?.id);
  });

  it('R8, R10, D71: mid-course it shows the minutes still needed and the streak', async () => {
    finishedToday(1);
    await home();
    expect(screen.getByText("6 more minutes to reach today's goal")).toBeOnTheScreen();
    // D71: one lesson today is a streak day, even with the goal not met yet.
    expect(screen.getByLabelText('Streak: 1 day')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: `Continue: ${title(1)}` })).toBeOnTheScreen();
  });

  it('R10: when the goal is met it says so', async () => {
    finishedToday(3);
    await home();
    expect(screen.getByText('Goal met. Well done.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Streak: 1 day')).toBeOnTheScreen();
    expect(screen.getByTestId('hero-happy', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('D36: hero is idle during the day and sleepy in late evening when today’s goal is unmet', async () => {
    setClockForTests({
      now: () => new Date(2027, 0, 11, 14, 0, 0),
      timeZone: () => 'Asia/Yerevan',
    });
    const view = await home();
    expect(view).toBeDefined();
    expect(screen.getByTestId('hero-idle', { includeHiddenElements: true })).toBeOnTheScreen();
    await screen.unmount();

    setClockForTests({
      now: () => new Date(2027, 0, 11, 21, 0, 0),
      timeZone: () => 'Asia/Yerevan',
    });
    await home();
    expect(screen.getByTestId('hero-sleepy', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('D96 (D41 case): one Start and hero mark the first gap; lessons up to the mark open', async () => {
    useProgress.setState({ results: [fakeResult({ lessonId: lessons[1]?.id ?? '' })] });
    // The server's mark: lesson 3 was open before lesson 1 was added in the middle.
    useServer.setState({
      snapshot: fakeServerState({
        courses: [
          {
            courseId: 'simple-bible',
            active: true,
            currentLessonId: lessons[2]?.id ?? '',
            completedLessonIds: [],
          },
        ],
      }),
    });
    const open = await home();
    expect(
      screen.getByRole('button', { name: `Lesson 1, ${title(0)}, current lesson` }),
    ).toBeOnTheScreen();
    expect(screen.getAllByText('Start · 1')).toHaveLength(1);
    expect(
      screen.getAllByTestId(/^hero-(idle|sleepy)$/, { includeHiddenElements: true }),
    ).toHaveLength(1);
    expect(screen.getByRole('button', { name: `Lesson 2, ${title(1)}, done` })).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: `Lesson 4, ${title(3)}, not yet open` }),
    ).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: `Lesson 3, ${title(2)}, unlocked` }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start' }));
    expect(open).toHaveBeenCalledWith(lessons[2]?.id);
  });

  it('D96: a lesson done further ahead shows as done, and the road goes on from the first gap', async () => {
    // Lesson 3 was finished from a person's page; lessons 1 and 2 are not done.
    useProgress.setState({ results: [fakeResult({ lessonId: lessons[2]?.id ?? '' })] });
    await home();
    expect(
      screen.getByRole('button', { name: `Lesson 1, ${title(0)}, current lesson` }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: `Lesson 2, ${title(1)}, not yet open` }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: `Lesson 3, ${title(2)}, done` })).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: `Lesson 4, ${title(3)}, not yet open` }),
    ).toBeDisabled();
  });

  it('S05: Start and the hero both open the same lesson as Continue', async () => {
    finishedToday(2);
    const open = await home();
    await fireEvent.press(screen.getByRole('button', { name: 'Start · 3' }));
    await fireEvent.press(
      screen.getByRole('button', { name: `Lesson 3, ${title(2)}, current lesson` }),
    );
    expect(open.mock.calls).toEqual([[lessons[2]?.id], [lessons[2]?.id]]);
  });

  it('R4: with every lesson done, no Continue and a kind note', async () => {
    finishedToday(lessons.length);
    await home();
    expect(
      screen.getByText("You've finished every lesson for now. New ones are coming."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Continue/ })).toBeNull();
  });

  it('D9: tapping a lit lamp offers Repeat and unavailable lamps do nothing', async () => {
    finishedToday(1);
    const open = await home();
    await fireEvent.press(screen.getByRole('button', { name: `Lesson 1, ${title(0)}, done` }));
    await fireEvent.press(screen.getByRole('button', { name: 'Repeat' }));
    expect(open).toHaveBeenCalledWith(lessons[0]?.id);
    expect(
      screen.getByRole('button', { name: `Lesson 4, ${title(3)}, not yet open` }),
    ).toBeDisabled();
  });

  it('R23, D27: in production with no approved lessons, Home shows a calm empty state', async () => {
    env.contentChannel = 'production';
    await home();
    expect(screen.getByText('Simple Bible')).toBeOnTheScreen();
    expect(
      screen.getByText('The first lessons of this course are on their way.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/finished every lesson/)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Continue/ })).toBeNull();
  });

  it('R29: pulling down syncs now; the numbers then come from the server', async () => {
    useServer.setState({ snapshot: null });
    const onRefresh = jest.fn(() => {
      useServer.getState().saveSnapshot(
        fakeServerState({
          today: localDate('2027-01-11'),
          todayMinutes: 6,
          streak: { current: 5, longest: 5 },
          days: [
            {
              date: localDate('2027-01-11'),
              minutes: 6,
              sessions: 1,
              goalMinutes: 10,
              goalMet: false,
              protected: false,
            },
          ],
        }),
        '2027-01-11T15:00:00.000Z',
      );
      return Promise.resolve();
    });
    await render(
      <HomeScreen
        onOpenLesson={jest.fn()}
        onOpenPractice={() => {}}
        onOpenCourses={() => {}}
        onRefresh={onRefresh}
      />,
    );
    await fireEvent(screen.getByLabelText('0 of 10 min today'), 'refresh');
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('6 of 10 min today')).toBeOnTheScreen();
    useServer.setState({ snapshot: null });
  });
});
