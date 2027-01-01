import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { fakeChallengesApi, NOW, summary } from '@/api/testingChallenges';
import { i18n } from '@/i18n';
import { ok } from '@/lib/result';

import { ChallengeScreen } from './ChallengeScreen';
import { useChallenges, type ChallengesDeps } from './challengesFlow';
import { challengeLookup, useChallengeLookup } from './useChallengeLookup';

/* Audit issue 15: a challenge notification opened with the app closed showed "not found",
   because the list lives in memory only (D77) and the screen never loaded it. */

const refresh = () => Promise.resolve(ok(true as const));

function Probe({ id, deps }: { id: string; deps: ChallengesDeps }) {
  const { lookup } = useChallengeLookup(id, deps);
  return <Text>{lookup.kind}</Text>;
}

function Route({ id, deps }: { id: string; deps: ChallengesDeps }) {
  const { lookup, retry } = useChallengeLookup(id, deps);
  return (
    <ChallengeScreen
      challenge={lookup.kind === 'found' ? lookup.challenge : null}
      now={NOW}
      deps={deps}
      friendsDeps={null}
      friends={[]}
      onBack={jest.fn()}
      onGone={jest.fn()}
      onReload={jest.fn()}
      loading={lookup.kind === 'loading'}
      loadError={lookup.kind === 'failed' ? lookup.error : null}
      onRetry={retry}
    />
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  useChallenges.getState().clear();
});

describe('challengeLookup (audit issue 15)', () => {
  const c = summary();
  it('R40: found in memory is shown at once', () => {
    expect(challengeLookup(c, { status: 'idle', error: null }, false)).toEqual({
      kind: 'found',
      challenge: c,
    });
  });

  it('R40: missing is loading until a load since opening has finished', () => {
    expect(challengeLookup(null, { status: 'ready', error: null }, false).kind).toBe('loading');
    expect(challengeLookup(null, { status: 'loading', error: null }, true).kind).toBe('loading');
    expect(challengeLookup(null, { status: 'ready', error: null }, true).kind).toBe('gone');
    expect(challengeLookup(null, { status: 'error', error: 'offline' }, true)).toEqual({
      kind: 'failed',
      error: 'offline',
    });
  });
});

describe('the challenge screen opened from a notification (audit issue 15)', () => {
  it('R40: with the app closed, it loads the list and shows the challenge', async () => {
    const fake = fakeChallengesApi([summary()]);
    await render(<Route id={summary().id} deps={{ api: fake.api, refresh }} />);
    expect(await screen.findByRole('header', { name: '30 lessons together' })).toBeOnTheScreen();
    expect(screen.queryByText('This challenge is no longer here.')).toBeNull();
    expect(fake.calls.filter((call) => call.method === 'list')).toHaveLength(1);
  });

  it('R40: a list loaded earlier without this new challenge is loaded again', async () => {
    useChallenges.getState().loaded([]);
    const fake = fakeChallengesApi([summary()]);
    await render(<Route id={summary().id} deps={{ api: fake.api, refresh }} />);
    expect(await screen.findByRole('header', { name: '30 lessons together' })).toBeOnTheScreen();
  });

  it('R40: "no longer here" only after the load finished without it', async () => {
    const fake = fakeChallengesApi([]);
    await render(<Probe id="ch-missing" deps={{ api: fake.api, refresh }} />);
    expect(await screen.findByText('gone')).toBeOnTheScreen();
  });

  it('R40: offline says so and offers Try again, which loads again', async () => {
    const fake = fakeChallengesApi([summary()]);
    fake.failures.push({ kind: 'offline' });
    await render(<Route id={summary().id} deps={{ api: fake.api, refresh }} />);
    expect(await screen.findByText(/Couldn’t load your challenges\./)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('header', { name: '30 lessons together' })).toBeOnTheScreen();
  });
});
