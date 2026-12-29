import { act, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { nativeIdToken, nativeSignOut } from '@/api/nativeSignIn';
import RootLayout from '@/app/_layout';
import SignUpRoute from '@/app/sign-up';
import { i18n } from '@/i18n';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';

/* An app without the Google sign-in native module, as in Expo Go: loading the package throws, the
   way it does on the phone. These imports above load the whole app; before D97 they crashed. */
jest.mock('@react-native-google-signin/google-signin', () => {
  throw new Error(
    "TurboModuleRegistry.getEnforcing(...): 'RNGoogleSignin' could not be found. Verify that a module by this name is registered in the native binary.",
  );
});

// Jest has no notification centre; this test is about loading the app, not about reminders.
jest.mock('@/data/appReminders', () => ({ startReminders: () => () => {} }));
jest.mock('@/lib/notifications', () => ({
  ...jest.requireActual<typeof import('@/lib/notifications')>('@/lib/notifications'),
  useNotificationTaps: () => {},
}));

// Accounts off: no sync to start in Jest. _layout still imports the sign-in code at start, the
// path that crashed in Expo Go.
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: {
    contentChannel: 'development',
    feedbackUrl: undefined,
    supabase: undefined,
    googleWebClientId: 'web-client.apps.googleusercontent.com',
    googleIosClientId: 'ios-client.apps.googleusercontent.com',
    privacyUrl: 'https://example.com/privacy',
    termsUrl: 'https://example.com/terms',
  },
}));

jest.setTimeout(20_000);

const missingLogged = () =>
  jest
    .mocked(console.error)
    .mock.calls.some(([m]) => typeof m === 'string' && m.includes('RNGoogleSignin is missing'));

describe('without the Google sign-in module (D97)', () => {
  beforeEach(async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    useAccount.setState(SIGNED_OUT);
    useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true });
    await i18n.changeLanguage('en');
  });
  afterEach(() => jest.restoreAllMocks());

  it('D97: the root layout loads and shows the first screen', async () => {
    await renderRouter({
      _layout: RootLayout,
      index: () => <Text>first screen</Text>,
    });
    expect(await screen.findByText('first screen')).toBeOnTheScreen();
  });

  it('D97: sign-up hides the Google button, and a build that should have it logs a clear error', async () => {
    await renderRouter({ 'sign-up': SignUpRoute }, { initialUrl: '/sign-up?mode=sign_in' });
    await waitFor(() => expect(missingLogged()).toBe(true));
    await act(async () => {});
    expect(screen.getByRole('header', { name: 'Welcome back' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Sign in with Google' })).toBeNull();
  });

  it('D97, R28: Google sign-in reports unavailable, and sign-out (also used by deletion) still finishes', async () => {
    expect(await nativeIdToken('google')).toEqual({ ok: false, error: { kind: 'unavailable' } });
    await expect(nativeSignOut()).resolves.toBeUndefined();
  });
});
