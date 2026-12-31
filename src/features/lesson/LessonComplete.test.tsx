import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { setClockForTests } from '@/lib/clock';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { useServer } from '@/state/server';
import { fakeResult } from '@/state/testing';

import { LessonComplete } from './LessonComplete';

const result = fakeResult();
const moment = { mood: 'happy', line: null, confetti: false } as const;

describe('Complete', () => {
  beforeEach(() => {
    useAccount.setState({ ...SIGNED_OUT });
    useServer.setState({ status: 'idle', problem: null });
    useProgress.setState({ results: [result], rejected: [] });
  });
  afterEach(() => useAccount.setState({ ...SIGNED_OUT }));

  it('D31: local storage errors offer a retry even before sign-up', async () => {
    const retry = jest.fn(async () => {});
    const before = useProgress.disk.getState();
    try {
      await render(<LessonComplete result={result} moment={moment} onContinue={jest.fn()} />);
      await act(async () => useProgress.disk.setState({ failed: true, retry }));
      expect(screen.getByText(/save on this phone/i)).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
      expect(retry).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => useProgress.disk.setState(before));
    }
  });

  it('S09: the subtitle never repeats the minutes "+4 minutes" already shows', async () => {
    const cheer = {
      mood: 'cheer',
      line: { key: 'hero.lessonComplete.1', values: { count: 4 } },
      confetti: true,
    } as const;
    await render(<LessonComplete result={result} moment={cheer} onContinue={jest.fn()} />);
    expect(screen.getByText('Great work. Time well spent.')).toBeOnTheScreen();
    expect(screen.getByLabelText('+4 minutes')).toBeOnTheScreen();
    expect(screen.queryByText(/minutes well spent/)).toBeNull();
    expect(screen.getByRole('header', { name: 'Lesson complete' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Close' })).toBeOnTheScreen();
  });

  it('D61: without an account nothing is said about saving', async () => {
    await render(<LessonComplete result={result} moment={moment} onContinue={jest.fn()} />);
    expect(screen.queryByText(/save/i)).toBeNull();
  });

  it('D61: signed in, it says Saving…, then Saved', async () => {
    useAccount.getState().signedIn('user-1', null, 'none');
    useProgress.setState({ results: [{ ...result, sync: 'pending' }] });
    useServer.setState({ status: 'syncing' });
    await render(<LessonComplete result={result} moment={moment} onContinue={jest.fn()} />);
    expect(screen.getByText('Saving…')).toBeOnTheScreen();
    await act(async () => {
      useProgress
        .getState()
        .applyVerdicts([{ clientResultId: result.clientResultId, status: 'accepted', flags: [] }]);
      useServer.setState({ status: 'idle' });
    });
    expect(screen.getByText('Saved')).toBeOnTheScreen();
  });

  it.each([
    ['offline', 'waiting', "Will save when you're online"],
    ['unreachable', 'waiting', 'Saved on this phone. Trying again soon'],
    ['server', 'waiting', 'Saved on this phone. Trying again soon'],
    ['refused', 'idle', 'Saved on this phone'],
    ['signed_out', 'idle', 'Saved on this phone'],
  ] as const)(
    'D61, D100: when the last sync failed (%s) it says why, truly',
    async (problem, status, text) => {
      useAccount.getState().signedIn('user-1', null, 'none');
      useServer.setState({ status, problem });
      await render(<LessonComplete result={result} moment={moment} onContinue={jest.fn()} />);
      expect(screen.getByText(text)).toBeOnTheScreen();
      if (problem !== 'offline') expect(screen.queryByText(/when you're online/)).toBeNull();
    },
  );

  describe('R30, D71: a lesson finished too quickly', () => {
    /** 6 exercises: the limit is 30 seconds. */
    const took = (seconds: number) =>
      fakeResult({
        startedAt: new Date(Date.parse(result.finishedAt) - seconds * 1000).toISOString(),
      });
    const note = /It was very quick, so it doesn't count for today's streak/;
    // The result's day (2027-01-11) is today.
    beforeEach(() => setClockForTests({ now: () => new Date('2027-01-11T09:00:00.000Z') }));
    afterEach(() => setClockForTests(null));

    it('R30, D71: just under the limit: a kind note, no minutes and no streak day', async () => {
      const quick = took(29);
      useProgress.setState({ results: [quick] });
      await render(
        <LessonComplete result={quick} moment={moment} fromStreak={0} onContinue={jest.fn()} />,
      );
      expect(screen.getByText(note)).toBeOnTheScreen();
      expect(screen.queryByText('+4 minutes')).toBeNull();
      expect(screen.getByLabelText('Streak: 0 days')).toBeOnTheScreen();
    });

    it('R30: exactly at the limit counts as usual, with no note', async () => {
      const fine = took(30);
      useProgress.setState({ results: [fine] });
      await render(
        <LessonComplete result={fine} moment={moment} fromStreak={0} onContinue={jest.fn()} />,
      );
      expect(screen.queryByText(note)).toBeNull();
      expect(screen.getByLabelText('Streak: 1 day')).toBeOnTheScreen();
    });

    it('R29, D71: after the sync the note and the streak stay the same', async () => {
      useAccount.getState().signedIn('user-1', null, 'none');
      const quick = { ...took(29), sync: 'pending' as const };
      useProgress.setState({ results: [quick] });
      await render(
        <LessonComplete result={quick} moment={moment} fromStreak={0} onContinue={jest.fn()} />,
      );
      expect(screen.getByLabelText('Streak: 0 days')).toBeOnTheScreen();
      await act(async () =>
        useProgress
          .getState()
          .applyVerdicts([
            { clientResultId: quick.clientResultId, status: 'progress_only', flags: ['too_fast'] },
          ]),
      );
      expect(screen.getByText(note)).toBeOnTheScreen();
      expect(screen.getByLabelText('Streak: 0 days')).toBeOnTheScreen();
    });
  });

  it('D11, D61: a refused lesson says nothing here (only Me mentions it)', async () => {
    useAccount.getState().signedIn('user-1', null, 'none');
    await render(<LessonComplete result={result} moment={moment} onContinue={jest.fn()} />);
    await act(async () =>
      useProgress
        .getState()
        .applyVerdicts([{ clientResultId: result.clientResultId, status: 'rejected', flags: [] }]),
    );
    expect(screen.queryByText(/save/i)).toBeNull();
  });
});
