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
import MeTab from '@/app/(tabs)/me';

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
const supportCard = () => screen.queryByTestId('support-card');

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
    useSupportFlagOverride.setState({ override: null, storeOverride: null });
    useFakeSupport.setState({ state: 'none', badgeVisible: false });
  });

  it.each<FakeSupportState>(['none', 'active', 'cancelled', 'ended'])(
    'D92: with support turned off in a development build, Me is unchanged (%s)',
    async (state) => {
      await me(state, false);
      expect(badge()).toBeNull();
      expect(lampsRow()).toBeNull();
      expect(supportCard()).toBeNull();
    },
  );

  it('D92: a supporter sees the badge and My lamps with the lamp in use; no support card', async () => {
    useLampChoice.getState().choose('user-1', 'apricot');
    const { onOpenLamps } = await me('active', true);
    expect(badge()).toBeOnTheScreen();
    expect(supportCard()).toBeNull();
    const row = screen.getByRole('button', { name: 'My lamps, Apricot' });
    await fireEvent.press(row);
    expect(onOpenLamps).toHaveBeenCalledTimes(1);
  });

  it('D92: cancelled but still in the paid period keeps the badge', async () => {
    await me('cancelled', true);
    expect(badge()).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'My lamps, Original' })).toBeOnTheScreen();
    expect(supportCard()).toBeNull();
  });

  it('D92: when support ended: no badge, lamps stay, the support card comes back', async () => {
    const { onOpenSupport } = await me('ended', true);
    expect(badge()).toBeNull();
    expect(lampsRow()).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^Support\. Keep the lamp burning/ }));
    expect(onOpenSupport).toHaveBeenCalledTimes(1);
  });

  it('D92: not a supporter: no badge, no My lamps, the support card', async () => {
    await me('none', true);
    expect(badge()).toBeNull();
    expect(lampsRow()).toBeNull();
    expect(supportCard()).toBeOnTheScreen();
  });

  it('D92: the card sits right under the profile and streak, before the stats', async () => {
    await me('none', true);
    const tree = JSON.stringify(screen.toJSON());
    const streak = tree.indexOf('Streak: 0 days');
    const card = tree.indexOf('support-card');
    const stats = tree.indexOf('best streak');
    expect(streak).toBeGreaterThan(-1);
    expect([streak < card, card < stats]).toEqual([true, true]);
  });

  it('D92: the card shows in Armenian with the hy words', async () => {
    await i18n.changeLanguage('hy');
    await me('none', true);
    expect(screen.getByText('Օգնեք, որ ճրագը վառ մնա')).toBeOnTheScreen();
    expect(screen.getByText('Աջակցել')).toBeOnTheScreen();
  });

  it.each([
    [null, null, true],
    [true, false, false],
    [false, true, false],
  ])(
    'D92: on the Me tab with support %s and this store %s (null: default), the card shows: %s',
    async (flag, store, shows) => {
      useFakeSupport.setState({ state: 'none', badgeVisible: false });
      useSupportFlagOverride.setState({ override: flag, storeOverride: store });
      await render(<MeTab />);
      expect(supportCard() !== null).toBe(shows);
    },
  );

  it.each(['unavailable', 'offline', 'loading'] as const)(
    'D106: on the Me tab, the Support card stays while the store’s prices are %s',
    async (offers) => {
      useFakeSupport.setState({ state: 'none', badgeVisible: false, offers });
      await render(<MeTab />);
      expect(supportCard()).not.toBeNull();
      useFakeSupport.setState({ offers: 'ready' });
    },
  );

  it('D106: on the test payment source, the card says no money is taken', async () => {
    useFakeSupport.setState({ state: 'none', badgeVisible: false });
    await render(<MeTab />);
    expect(screen.getByText('Test payment, no money is taken')).toBeOnTheScreen();
  });

  it('D92: signed out, the support test data never shows', async () => {
    useAccount.setState({ ...SIGNED_OUT });
    await me('active', true);
    expect(badge()).toBeNull();
    expect(lampsRow()).toBeNull();
  });
});
