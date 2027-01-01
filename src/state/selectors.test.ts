import { act, renderHook } from '@testing-library/react-native';

import { localDate as d } from '@/domain/time.ts';
import { i18n } from '@/i18n';
import { setClockForTests } from '@/lib/clock';

import { SIGNED_OUT, useAccount } from './account';
import { followSavedLanguage } from './language';
import { useProgress } from './progress';
import {
  useFirstDay,
  useGoalMet,
  useLessonStates,
  useNextLesson,
  useSaveState,
  useStreak,
  useSyncSummary,
  useTodayMinutes,
  saveStateOf,
} from './selectors';
import { useServer } from './server';
import { DEFAULT_SETTINGS, useSettings } from './settings';
import { fakeResult, fakeServerState } from './testing';

// The bundled lessons are drafts, which only development and preview builds show (D27).
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

let n = 0;
/** A lesson finished at `finishedAt` (UTC), on its Yerevan date, after 4 minutes of work. */
function finished(finishedAt: string, localDate: string, lessonId = 'sb-1-01', estMinutes = 4) {
  n += 1;
  return fakeResult({
    clientResultId: `id-${n}`,
    startedAt: new Date(Date.parse(finishedAt) - 4 * 60_000).toISOString(),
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

describe('D61, D100: the save note on Complete', () => {
  it('D100: it says only what is true for the result and the last sync', () => {
    expect(saveStateOf(undefined, 'idle', null)).toBeNull();
    expect(saveStateOf('accepted', 'waiting', 'offline')).toBe('saved');
    expect(saveStateOf('progress_only', 'idle', null)).toBe('saved');
    expect(saveStateOf('pending', 'syncing', 'offline')).toBe('saving');
    expect(saveStateOf('local', 'idle', null)).toBe('saving');
    expect(saveStateOf('pending', 'waiting', 'offline')).toBe('later');
    expect(saveStateOf('pending', 'waiting', 'unreachable')).toBe('retry');
    expect(saveStateOf('pending', 'waiting', 'server')).toBe('retry');
    expect(saveStateOf('pending', 'idle', 'refused')).toBe('onPhone');
    expect(saveStateOf('pending', 'idle', 'signed_out')).toBe('onPhone');
  });

  it('D101: a held result, or one waiting behind it, says it is saved on this phone', () => {
    expect(saveStateOf('pending', 'idle', null, true)).toBe('onPhone');
    expect(saveStateOf('pending', 'syncing', null, true)).toBe('saving');
    expect(saveStateOf('accepted', 'idle', null, true)).toBe('saved');
  });
});

describe('selectors', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2027-01-11T19:58:00.000Z') }); // 23:58 in Yerevan
    setClockForTests({ timeZone: () => 'Asia/Yerevan' });
    useProgress.setState({ results: [], rejected: [] });
    useSettings.setState(DEFAULT_SETTINGS);
    useServer.setState({ snapshot: null, lastSyncAt: null, status: 'idle' });
    useAccount.setState({ ...SIGNED_OUT });
  });
  afterEach(() => {
    setClockForTests(null);
    jest.useRealTimers();
  });

  it('R8, R10, D71: minutes today, goal met and streak', async () => {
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
    // D71: today counts already, with the goal not met yet.
    expect(result.current.streak).toMatchObject({ current: 2, lastStreakDate: '2027-01-11' });

    await act(async () => {
      useProgress
        .getState()
        .addResult(finished('2027-01-11T19:57:00Z', '2027-01-11', 'sb-1-03', 3));
    });
    expect(result.current.minutes).toBe(7);
    expect(result.current.goalMet).toBe(true);
    // Meeting the goal adds nothing to the streak.
    expect(result.current.streak).toMatchObject({ current: 2, lastStreakDate: '2027-01-11' });
  });

  it('D63: lessons kept from another account count only for that account', async () => {
    const kept = { ...finished('2027-01-11T08:00:00Z', '2027-01-11'), owner: 'user-a' };
    useProgress.setState({ results: [kept] });
    useAccount.setState({ ...SIGNED_OUT, userId: 'user-b', consent: 'none' });
    const { result } = await renderHook(() => ({
      minutes: useTodayMinutes(),
      firstDay: useFirstDay(),
      done: useLessonStates('simple-bible')[0]?.state,
    }));
    expect(result.current).toEqual({ minutes: 0, firstDay: true, done: 'current' });
    await act(async () => {
      useAccount.setState({ userId: 'user-a' });
    });
    expect(result.current).toEqual({ minutes: 4, firstDay: false, done: 'done' });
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

  describe('with an official snapshot (R29, D60)', () => {
    const snapshot = fakeServerState({
      today: d('2027-01-11'),
      todayMinutes: 6,
      // Today has an accepted lesson, so the official streak counts it already (D71).
      streak: { current: 3, longest: 5 },
      days: [
        {
          date: d('2027-01-10'),
          minutes: 10,
          sessions: 2,
          goalMinutes: 10,
          goalMet: true,
          protected: false,
        },
        {
          date: d('2027-01-11'),
          minutes: 6,
          sessions: 1,
          goalMinutes: 10,
          goalMet: false,
          protected: false,
        },
      ],
      courses: [
        {
          courseId: 'simple-bible',
          active: true,
          currentLessonId: 'sb-1-03',
          completedLessonIds: ['sb-1-01', 'sb-1-02'],
        },
      ],
    });
    const AT = '2027-01-11T19:00:00.000Z';

    it('R29: a fresh official day survives a phone clock two days ahead and rolls over in the saved zone', async () => {
      jest.setSystemTime(new Date('2027-01-13T19:58:00Z'));
      setClockForTests({ timeZone: () => 'UTC' });
      const { result } = await home();
      await act(() =>
        useServer
          .getState()
          .saveSnapshot(
            { ...snapshot, serverTime: '2027-01-11T19:58:00Z', todayMinutes: 6 },
            new Date().toISOString(),
          ),
      );
      expect(result.current).toMatchObject({ minutes: 6, streak: { current: 3 } });
      await act(() => {
        jest.advanceTimersByTime(3 * 60000);
      });
      expect(result.current).toMatchObject({ minutes: 0, streak: { current: 3 } });
    });

    it.each(['lesson', 'practice'] as const)(
      'D60: a pending %s follows the saved zone across midnight',
      async (kind) => {
        const at = '2027-01-11T20:10:00Z';
        jest.setSystemTime(new Date(at));
        setClockForTests({ timeZone: () => 'UTC' });
        useServer
          .getState()
          .saveSnapshot(
            { ...snapshot, today: d('2027-01-12'), serverTime: at, todayMinutes: 0 },
            at,
          );
        const pending = fakeResult({
          kind,
          timeZone: 'UTC',
          finishedAt: at,
          localDate: d('2027-01-11'),
          sync: 'pending',
        });
        useProgress.setState({ results: [pending] });
        const { result } = await home();
        expect(result.current).toMatchObject({ minutes: 4, streak: { current: 4 } });
        expect(pending.localDate).toBe('2027-01-11');
      },
    );

    it('R29, D60: Home shows the official numbers plus the lessons not sent yet', async () => {
      useServer.getState().saveSnapshot(snapshot, AT);
      useProgress.setState({
        results: [
          { ...finished('2027-01-11T08:00:00Z', '2027-01-11', 'sb-1-01', 6), sync: 'accepted' },
          { ...finished('2027-01-11T19:00:00Z', '2027-01-11', 'sb-1-02', 4), sync: 'pending' },
        ],
      });
      const { result } = await home();
      // The accepted 6 minutes are already in the official 6.
      expect(result.current).toMatchObject({ minutes: 10, goalMet: true });
      // D71: today already counts officially; the unsent lesson adds minutes, not a second day.
      expect(result.current.streak).toMatchObject({ current: 3, longest: 5 });
    });

    it('R29: when the server corrects the numbers, Home just follows', async () => {
      useServer.getState().saveSnapshot(snapshot, AT);
      const { result } = await home();
      expect(result.current.streak.current).toBe(3);
      await act(async () => {
        useServer.getState().saveSnapshot({ ...snapshot, streak: { current: 9, longest: 9 } }, AT);
      });
      expect(result.current.streak).toMatchObject({ current: 9, longest: 9 });
    });

    it('R4, D16: lessons finished on another phone unlock the path here', async () => {
      useServer.getState().saveSnapshot(snapshot, AT);
      const { result } = await renderHook(() => ({
        next: useNextLesson('simple-bible'),
        first: useFirstDay(),
      }));
      expect([result.current.next?.lesson.id, result.current.first]).toEqual(['sb-1-03', false]);
    });
  });

  it('D61, D100: Complete says saving, saved, or later; nothing when not signed in', async () => {
    const r = finished('2027-01-11T19:00:00Z', '2027-01-11');
    useProgress.setState({ results: [{ ...r, sync: 'pending' }] });
    const { result } = await renderHook(() => useSaveState(r.clientResultId));
    expect(result.current).toBeNull();
    await act(async () => {
      useAccount.getState().signedIn('user-1', null, 'none');
      useServer.getState().setStatus('syncing');
    });
    expect(result.current).toBe('saving');
    await act(async () => useServer.getState().setStatus('waiting', 'offline'));
    expect(result.current).toBe('later');
    await act(async () =>
      useProgress
        .getState()
        .applyVerdicts([{ clientResultId: r.clientResultId, status: 'accepted', flags: [] }]),
    );
    expect(result.current).toBe('saved');
  });

  it('D61: Me counts the lessons waiting and the ones the server refused', async () => {
    const a = finished('2027-01-11T18:00:00Z', '2027-01-11');
    const b = finished('2027-01-11T19:00:00Z', '2027-01-11');
    useProgress.setState({ results: [a, { ...b, sync: 'pending' }] });
    const { result } = await renderHook(() => useSyncSummary());
    expect(result.current).toBeNull();
    await act(async () => {
      useAccount.getState().signedIn('user-1', null, 'none');
      useProgress
        .getState()
        .applyVerdicts([
          { clientResultId: b.clientResultId, status: 'rejected', flags: ['locked'] },
        ]);
    });
    expect(result.current).toEqual({ waiting: 1, lastSyncAt: null, notSaved: 1 });
  });

  it('D11: a lesson the server refuses turns back to "current" on the path', async () => {
    useProgress.setState({
      results: [
        { ...finished('2027-01-11T08:00:00Z', '2027-01-11', 'sb-1-01'), sync: 'accepted' },
        { ...finished('2027-01-11T09:00:00Z', '2027-01-11', 'sb-1-02'), sync: 'pending' },
      ],
    });
    const { result } = await renderHook(() => useNextLesson('simple-bible'));
    expect(result.current?.lesson.id).toBe('sb-1-03');
    const refused = useProgress.getState().results[1]?.clientResultId ?? '';
    await act(async () =>
      useProgress
        .getState()
        .applyVerdicts([{ clientResultId: refused, status: 'rejected', flags: [] }]),
    );
    expect(result.current?.lesson.id).toBe('sb-1-02');
  });
});
