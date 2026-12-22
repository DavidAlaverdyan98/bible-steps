import { fireEvent, render, screen } from '@testing-library/react-native';

import { i18n } from '@/i18n';
import { setClockForTests } from '@/lib/clock';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useLampChoice } from '@/state/lampChoice';
import { useProgress } from '@/state/progress';
import { useServer } from '@/state/server';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';

import { useFakeSupport, type FakeSupportState } from '../support/fakeSupportSource';
import { useSupportFlagOverride } from '../support/useSupport';
import { MeScreen } from './MeScreen';

jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

jest.setTimeout(15000);

async function me(state: FakeSupportState, flag: boolean | null) {
  useFakeSupport.setState({ state, badgeVisible: false });
  useSupportFlagOverride.setState({ override: flag });
  const onOpenLamps = jest.fn();
  const onOpenSupport = jest.fn();
  await render(
    <MeScreen
      username="david"
      avatarId={null}
      onOpenSettings={jest.fn()}
      onOpenLamps={onOpenLamps}
      onOpenSupport={onOpenSupport}
    />,
  );
  return { onOpenLamps, onOpenSupport };
}

const badge = () => screen.queryByLabelText('Supporter');
const lampsRow = () => screen.queryByRole('button', { name: /^My lamps/ });
const supportRow = () => screen.queryByRole('button', { name: 'Support Bible Steps' });

describe('Me with optional support (D92)', () => {
  beforeEach(async () => {
    setClockForTests({
      now: () => new Date('2027-01-13T11:00:00Z'),
      timeZone: () => 'Asia/Yerevan',
    });
    useAccount.setState({ ...SIGNED_OUT });
    useAccount.getState().signedIn('user-1', null, 'none');
    useServer.setState({ snapshot: null, lastSyncAt: null });
    useProgress.setState({ results: [], rejected: [] });
    useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true });
    useLampChoice.setState({ byUser: {} });
    await i18n.changeLanguage('en');
  });
  afterEach(() => {
    setClockForTests(null);
    useSupportFlagOverride.setState({ override: null });
    useFakeSupport.setState({ state: 'none', badgeVisible: false });
  });

  it.each<FakeSupportState>(['none', 'active', 'cancelled', 'ended'])(
    'D92: with the flag off, Me is unchanged (%s)',
    async (state) => {
      await me(state, null);
      expect(badge()).toBeNull();
      expect(lampsRow()).toBeNull();
      expect(supportRow()).toBeNull();
    },
  );

  it('D92: a supporter sees the badge and My lamps with the lamp in use; no support row', async () => {
    useLampChoice.getState().choose('user-1', 'apricot');
    const { onOpenLamps } = await me('active', true);
    expect(badge()).toBeOnTheScreen();
    expect(supportRow()).toBeNull();
    const row = screen.getByRole('button', { name: 'My lamps, Apricot' });
    await fireEvent.press(row);
    expect(onOpenLamps).toHaveBeenCalledTimes(1);
  });

  it('D92: cancelled but still in the paid period keeps the badge', async () => {
    await me('cancelled', true);
    expect(badge()).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'My lamps, Original' })).toBeOnTheScreen();
    expect(supportRow()).toBeNull();
  });

  it('D92: when support ended: no badge, lamps stay, the support row comes back', async () => {
    const { onOpenSupport } = await me('ended', true);
    expect(badge()).toBeNull();
    expect(lampsRow()).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Support Bible Steps' }));
    expect(onOpenSupport).toHaveBeenCalledTimes(1);
  });

  it('D92: not a supporter: no badge, no My lamps, the support row', async () => {
    await me('none', true);
    expect(badge()).toBeNull();
    expect(lampsRow()).toBeNull();
    expect(supportRow()).toBeOnTheScreen();
  });

  it('D92: signed out, the support test data never shows', async () => {
    useAccount.setState({ ...SIGNED_OUT });
    await me('active', true);
    expect(badge()).toBeNull();
    expect(lampsRow()).toBeNull();
  });
});
