import { act, renderHook } from '@testing-library/react-native';

import { localDate as d } from '@/domain/time.ts';
import { i18n } from '@/i18n';
import { setClockForTests } from '@/lib/clock';

import { followSavedLanguage } from './language';
import { useProgress } from './progress';
import {
  useGoalMet,
  useLessonStates,
  useNextLesson,
  useStreak,
  useTodayMinutes,
} from './selectors';
import { DEFAULT_SETTINGS, useSettings } from './settings';
import { fakeResult } from './testing';

// The bundled lessons are drafts, which only development and preview builds show (D27).
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

let n = 0;
/** A lesson finished at `finishedAt` (UTC), on its Yerevan date. */
function finished(finishedAt: string, localDate: string, lessonId = 'sb-1-01', estMinutes = 4) {
  n += 1;
  return fakeResult({
    clientResultId: `id-${n}`,
    finishedAt,
    localDate: d(localDate),
    lessonId,
    estMinutes,
  });
}

function home() {
  return renderHook(() => ({
    minutes: useTodayMinutes(),
    goalMet: useGoalMet(),
    streak: useStreak(),
  }));
}

describe('selectors', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2027-01-11T19:58:00.000Z') }); // 23:58 in Yerevan
    setClockForTests({ timeZone: () => 'Asia/Yerevan' });
    useProgress.setState({ results: [] });
    useSettings.setState(DEFAULT_SETTINGS);
  });
  afterEach(() => {
    setClockForTests(null);
    jest.useRealTimers();
  });

  it('R8, R10: minutes today, goal met and streak', async () => {
    useSettings.getState().setDailyGoal(5, d('2027-01-09'));
    useProgress.setState({
      results: [
        finished('2027-01-10T08:00:00Z', '2027-01-10', 'sb-1-01', 5),
        finished('2027-01-11T08:00:00Z', '2027-01-11', 'sb-1-02', 4),
      ],
    });
    const { result } = await home();
    expect(result.current.minutes).toBe(4);
    expect(result.current.goalMet).toBe(false);
    expect(result.current.streak).toMatchObject({ current: 1, longest: 1 }); // today isn't over

    await act(async () => {
      useProgress
        .getState()
        .addResult(finished('2027-01-11T19:57:00Z', '2027-01-11', 'sb-1-03', 3));
    });
    expect(result.current.minutes).toBe(7);
    expect(result.current.goalMet).toBe(true);
    expect(result.current.streak).toMatchObject({ current: 2, lastGoalDate: '2027-01-11' });
  });

  it('D2, R10: after midnight today starts at 0 and the streak stays', async () => {
    useProgress.setState({
      results: [
        finished('2027-01-11T08:00:00Z', '2027-01-11', 'sb-1-01', 5),
        finished('2027-01-11T19:59:00Z', '2027-01-11', 'sb-1-02', 5), // 23:59 local
      ],
    });
    const { result } = await home();
    expect(result.current).toMatchObject({ minutes: 10, goalMet: true });
    await act(async () => {
      jest.advanceTimersByTime(3 * 60_000); // 00:01 on the 12th
    });
    expect(result.current.minutes).toBe(0);
    expect(result.current.goalMet).toBe(false);
    expect(result.current.streak.current).toBe(1);
  });

  it('R10: a day without its goal resets the streak', async () => {
    useProgress.setState({
      results: [finished('2027-01-09T08:00:00Z', '2027-01-09', 'sb-1-01', 10)],
    });
    const { result } = await home();
    expect(result.current.streak).toMatchObject({ current: 0, longest: 1 });
  });

  it('R4, D16: lessons unlock in order; Continue opens the first not done', async () => {
    const { result } = await renderHook(() => ({
      lessons: useLessonStates('simple-bible'),
      next: useNextLesson('simple-bible'),
    }));
    expect(result.current.lessons.map((l) => l.state)).toEqual([
      'current',
      'locked',
      'locked',
      'locked',
      'locked',
    ]);
    expect(result.current.next?.lesson.id).toBe('sb-1-01');

    await act(async () => {
      useProgress.getState().addResult(finished('2027-01-11T08:00:00Z', '2027-01-11', 'sb-1-01'));
    });
    expect(result.current.lessons.map((l) => `${l.entry.lesson.id}:${l.state}`)).toEqual([
      'sb-1-01:done',
      'sb-1-02:current',
      'sb-1-03:locked',
      'sb-1-04:locked',
      'sb-1-05:locked',
    ]);
    expect(result.current.next?.lesson.id).toBe('sb-1-02');
  });

  it('R4: an unknown course has no lessons and nothing next', async () => {
    const { result } = await renderHook(() => useNextLesson('no-such-course'));
    expect(result.current).toBeNull();
  });

  it('R1: the saved language is applied to the app', async () => {
    const stop = followSavedLanguage();
    useSettings.getState().setUiLanguage('hy');
    expect(i18n.language).toBe('hy');
    stop();
    await i18n.changeLanguage('en');
  });
});
