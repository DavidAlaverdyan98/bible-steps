import { act, fireEvent, render, screen } from '@testing-library/react-native';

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
    useServer.setState({ status: 'idle' });
    useProgress.setState({ results: [result], rejected: [] });
  });
  afterEach(() => useAccount.setState({ ...SIGNED_OUT }));

  it('D31: local storage errors offer a retry even before sign-up', async () => {
    const retry = jest.fn(async () => {});
    const before=useProgress.disk.getState();
    try {
      await render(<LessonComplete result={result} moment={moment} onContinue={jest.fn()} />);
      await act(async () => useProgress.disk.setState({ failed:true, retry }));
      expect(screen.getByText(/save on this phone/i)).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole('button',{name:'Try again'}));
      expect(retry).toHaveBeenCalledTimes(1);
    } finally { await act(async () => useProgress.disk.setState(before)); }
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

  it("D61: offline it says it will save when you're online", async () => {
    useAccount.getState().signedIn('user-1', null, 'none');
    useServer.setState({ status: 'waiting' });
    await render(<LessonComplete result={result} moment={moment} onContinue={jest.fn()} />);
    expect(screen.getByText("Will save when you're online")).toBeOnTheScreen();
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
