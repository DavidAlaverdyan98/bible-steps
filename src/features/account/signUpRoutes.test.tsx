import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import AccountRoute from '@/app/account';
import LessonScreen from '@/app/lesson/[lessonId]';
import LanguageScreen from '@/app/onboarding/index';
import SignUpRoute from '@/app/sign-up';
import { rememberInvite, takePendingInvite } from '@/features/friends/friendsFlow';
import { i18n } from '@/i18n';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult } from '@/state/testing';

// A build with accounts on (the values are never called: the routes only decide where to go).
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: {
    contentChannel: 'development',
    feedbackUrl: undefined,
    supabase: { url: 'http://127.0.0.1:54321', publishableKey: 'test-key' },
    googleWebClientId: undefined,
    googleIosClientId: undefined,
    privacyUrl: 'https://example.com/privacy',
    termsUrl: 'https://example.com/terms',
  },
}));

function HomeStub() {
  return <Text>Home</Text>;
}

const routes = {
  index: HomeStub,
  'onboarding/index': LanguageScreen,
  'lesson/[lessonId]': LessonScreen,
  'sign-up': SignUpRoute,
  account: AccountRoute,
};

// The first render loads the lesson and onboarding screens cold, which can pass Jest's default 5 s
// on a busy machine; the assertions don't change.
jest.setTimeout(20_000);

describe('sign-up routes', () => {
  beforeEach(async () => {
    useAccount.setState(SIGNED_OUT);
    useProgress.setState({ results: [] });
    useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true });
    await i18n.changeLanguage('en');
  });

  it('R25: the first lesson opens without an account', async () => {
    await renderRouter(routes, { initialUrl: '/lesson/sb-1-01' });
    expect(screen).toHavePathname('/lesson/sb-1-01');
  });

  it('D104: after the first lesson, the next one opens without an account', async () => {
    useProgress.setState({ results: [fakeResult()] });
    await renderRouter(routes, { initialUrl: '/lesson/sb-1-02' });
    expect(screen).toHavePathname('/lesson/sb-1-02');
  });

  it('D104: S11 after the first lesson says progress is only on this phone, and "Not now" goes Home', async () => {
    useProgress.setState({ results: [fakeResult()] });
    await renderRouter(routes, { initialUrl: '/sign-up?from=lesson' });
    expect(screen.getByRole('header', { name: 'Save your progress' })).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Without an account, your progress is only on this phone. If you delete the app, it’s lost.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(screen).toHavePathname('/');
    // The Home reminder comes a week later.
    expect(useSettings.getState().signUpAskedAt).not.toBeNull();
  });

  it('D104: signed in, waiting for consent, S11 has no "Not now"', async () => {
    useAccount.setState({ ...SIGNED_OUT, userId: 'user-1', consent: 'first', checked: true });
    await renderRouter(routes, { initialUrl: '/sign-up?mode=consent' });
    expect(screen.queryByRole('button', { name: 'Not now' })).toBeNull();
  });

  it('D104: signed in, the next lesson opens', async () => {
    useAccount.setState({ ...SIGNED_OUT, userId: 'user-1', consent: 'none' });
    useProgress.setState({ results: [fakeResult()] });
    await renderRouter(routes, { initialUrl: '/lesson/sb-1-02' });
    expect(screen).toHavePathname('/lesson/sb-1-02');
  });

  it('R25: S01 offers "I already have an account", which opens S11 to sign in', async () => {
    useSettings.setState(DEFAULT_SETTINGS);
    await renderRouter(routes, { initialUrl: '/onboarding' });
    await fireEvent.press(screen.getByRole('button', { name: 'I already have an account' }));
    expect(screen).toHavePathname('/sign-up');
    expect(screen.getByRole('header', { name: 'Welcome back' })).toBeOnTheScreen();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('D77: leaving sign-up with Back forgets the remembered invite code', async () => {
    rememberInvite('abc123');
    const view = await renderRouter(routes, { initialUrl: '/sign-up' });
    await view.unmount();
    expect(takePendingInvite()).toBeNull();
  });

  it('D95: with the Google sign-in module in the build, S11 shows the Google button', async () => {
    await renderRouter(routes, { initialUrl: '/sign-up?mode=sign_in' });
    expect(await screen.findByRole('button', { name: 'Sign in with Google' })).toBeOnTheScreen();
  });
});
