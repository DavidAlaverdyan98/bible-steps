import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import MeTab from '@/app/(tabs)/me';
import { i18n } from '@/i18n';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult } from '@/state/testing';

import { useFakeSupport } from '../support/fakeSupportSource';
import { useSupportFlagOverride } from '../support/useSupport';

// A build with accounts on (D44).
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: {
    contentChannel: 'development',
    feedbackUrl: undefined,
    supabase: { url: 'http://127.0.0.1:54321', publishableKey: 'test-key' },
    googleWebClientId: undefined,
    googleIosClientId: undefined,
    privacyUrl: undefined,
    termsUrl: undefined,
  },
}));

jest.setTimeout(15000);

describe('Me without an account (D104)', () => {
  beforeEach(async () => {
    useAccount.setState(SIGNED_OUT);
    useProgress.setState({ results: [fakeResult()] });
    useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true });
    useFakeSupport.setState({ state: 'none', badgeVisible: false, offers: 'ready' });
    useSupportFlagOverride.setState({ override: null, storeOverride: null });
    await i18n.changeLanguage('en');
    jest.spyOn(router, 'push').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('D104: "Save your progress" opens S11 and says progress is only on this phone', async () => {
    await render(<MeTab />);
    expect(screen.getByRole('header', { name: 'Save your progress' })).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Without an account, your progress is only on this phone. If you delete the app, it’s lost.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Save my progress' }));
    expect(router.push).toHaveBeenCalledWith('/sign-up');
  });

  it('D104: Support asks for an account first', async () => {
    await render(<MeTab />);
    await fireEvent.press(screen.getByTestId('support-card'));
    expect(router.push).toHaveBeenCalledWith('/sign-up');
  });

  it('D104: signed in, no "Save your progress" card', async () => {
    useAccount.setState({ ...SIGNED_OUT, userId: 'user-1', consent: 'none' });
    await render(<MeTab />);
    expect(screen.queryByRole('header', { name: 'Save your progress' })).toBeNull();
  });
});
