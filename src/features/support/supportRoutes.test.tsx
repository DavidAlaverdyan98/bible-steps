import { Slot } from 'expo-router';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import OnboardingLayout from '@/app/onboarding/_layout';
import LanguageScreen from '@/app/onboarding/index';
import SignUpRoute from '@/app/sign-up';
import SupportRoute from '@/app/support/index';
import MyLampsRoute from '@/app/support/lamps';
import SupportThanksRoute from '@/app/support/thanks';
import { i18n } from '@/i18n';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useLampChoice } from '@/state/lampChoice';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';

import { FAKE_DEFAULTS, useFakeSupport } from './fakeSupportSource';
import { SupportLampProvider } from './SupportLampProvider';
import { useSupportFlagOverride } from './useSupport';

// Every hero shows, as text, the lamp it would wear.
jest.mock('@/ui/hero/Hero', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const { useLampStyle } = jest.requireActual<typeof import('@/ui/hero/LampStyleContext')>(
    '@/ui/hero/LampStyleContext',
  );
  return {
    Hero: ({ lampStyle }: { lampStyle?: string }) => {
      const provided = useLampStyle();
      return <Text testID="hero-lamp">{lampStyle ?? provided}</Text>;
    },
  };
});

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

jest.setTimeout(20_000);

/** The root layout's part that matters here: every hero wears the user's lamp. */
function Root() {
  return (
    <SupportLampProvider>
      <Slot />
    </SupportLampProvider>
  );
}

const routes = {
  _layout: Root,
  me: () => null,
  'support/index': SupportRoute,
  'support/lamps': MyLampsRoute,
  'support/thanks': SupportThanksRoute,
  'onboarding/_layout': OnboardingLayout,
  'onboarding/index': LanguageScreen,
  'sign-up': SignUpRoute,
};

const heroLamps = () => screen.getAllByTestId('hero-lamp').map((n) => n.props.children as string);

describe('support routes (D92)', () => {
  beforeEach(async () => {
    useAccount.setState({ ...SIGNED_OUT });
    useAccount.getState().signedIn('user-1', null, 'none');
    useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true });
    useLampChoice.setState({ byUser: { 'user-1': 'apricot' } });
    useFakeSupport.setState({ state: 'active', badgeVisible: false });
    await i18n.changeLanguage('en');
  });
  afterEach(() => {
    useSupportFlagOverride.setState({ override: null, storeOverride: null });
    useFakeSupport.setState({ ...FAKE_DEFAULTS });
  });

  it('D92: with support turned off (development switch), My lamps does not open', async () => {
    useSupportFlagOverride.setState({ override: false });
    await renderRouter(routes, { initialUrl: '/support/lamps' });
    expect(screen).toHavePathname('/me');
  });

  it('D92: with the flag on, choosing a lamp saves it for this account', async () => {
    useSupportFlagOverride.setState({ override: true });
    await renderRouter(routes, { initialUrl: '/support/lamps' });
    await fireEvent.press(screen.getByRole('radio', { name: 'Lake Sevan, New this month' }));
    expect(useLampChoice.getState().byUser).toEqual({ 'user-1': 'sevan' });
  });

  it('D92: onboarding always shows the original lamp', async () => {
    useSupportFlagOverride.setState({ override: true });
    await renderRouter(routes, { initialUrl: '/onboarding' });
    expect(heroLamps().length).toBeGreaterThan(0);
    expect(new Set(heroLamps())).toEqual(new Set(['original']));
  });

  it('D92: sign-up always shows the original lamp', async () => {
    useSupportFlagOverride.setState({ override: true });
    await renderRouter(routes, { initialUrl: '/sign-up' });
    expect(heroLamps().length).toBeGreaterThan(0);
    expect(new Set(heroLamps())).toEqual(new Set(['original']));
  });
});

describe('support screens (D92)', () => {
  beforeEach(async () => {
    useAccount.setState({ ...SIGNED_OUT });
    useAccount.getState().signedIn('user-1', null, 'none');
    useAccount.setState({ username: 'david' });
    useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true });
    useLampChoice.setState({ byUser: {} });
    useFakeSupport.setState({ ...FAKE_DEFAULTS, delayMs: 0 });
    await i18n.changeLanguage('en');
  });
  afterEach(() => {
    useSupportFlagOverride.setState({ override: null, storeOverride: null });
    useFakeSupport.setState({ ...FAKE_DEFAULTS });
  });

  it.each(['/support', '/support/thanks?kind=monthly&lamp=pomegranate'])(
    'D92: with support turned off, %s does not open, not even by a link',
    async (url) => {
      useSupportFlagOverride.setState({ override: false, storeOverride: true });
      await renderRouter(routes, { initialUrl: url });
      expect(screen).toHavePathname('/me');
    },
  );

  it.each(['/support', '/support/thanks?kind=once'])(
    "D92: with this phone's store switched off, %s does not open",
    async (url) => {
      useSupportFlagOverride.setState({ override: true, storeOverride: false });
      await renderRouter(routes, { initialUrl: url });
      expect(screen).toHavePathname('/me');
    },
  );

  it('D92: signed out, the support screen does not open', async () => {
    useAccount.setState({ ...SIGNED_OUT });
    useSupportFlagOverride.setState({ override: true, storeOverride: true });
    await renderRouter(routes, { initialUrl: '/support' });
    expect(screen).toHavePathname('/me');
  });

  it('D92: monthly support ends on the thank-you with the badge and the first lamp', async () => {
    useSupportFlagOverride.setState({ override: true, storeOverride: true });
    await renderRouter(routes, { initialUrl: '/support' });
    await fireEvent.press(screen.getByRole('button', { name: 'Support with $3 a month' }));
    expect(await screen.findByText('Thank you, @david!')).toBeTruthy();
    expect(screen).toHavePathname('/support/thanks');
    expect(screen.getByText('Supporter badge')).toBeTruthy();
    expect(screen.getByText('Pomegranate')).toBeTruthy();
    expect(screen.getByText('Your first monthly lamp')).toBeTruthy();
  });

  it('D92: a one-time gift ends on a thank-you only', async () => {
    useSupportFlagOverride.setState({ override: true, storeOverride: true });
    await renderRouter(routes, { initialUrl: '/support' });
    await fireEvent.press(screen.getByRole('radio', { name: 'Once' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Give $30 once' }));
    expect(await screen.findByText('Thank you, @david!')).toBeTruthy();
    expect(screen.queryByText('Supporter badge')).toBeNull();
    expect(screen.queryByRole('button', { name: 'See my lamps' })).toBeNull();
  });

  it.each([
    ['next_payment', 'Your new amount, $5.00 a month, starts at your next payment.'],
    ['now_refund', 'Your plan is now $5.00 a month.'],
    ['next_renewal', 'Your plan changes to $5.00 a month when it renews.'],
  ])('D92: after a plan change (%s) the thank-you says when it starts', async (when, text) => {
    useSupportFlagOverride.setState({ override: true, storeOverride: true });
    await renderRouter(routes, { initialUrl: `/support/thanks?kind=monthly&changed=${when}&to=5` });
    expect(await screen.findByText(text)).toBeTruthy();
  });

  it('D92: a plan change link with an amount or timing we do not sell says only thank you', async () => {
    useSupportFlagOverride.setState({ override: true, storeOverride: true });
    await renderRouter(routes, { initialUrl: '/support/thanks?kind=monthly&changed=soon&to=7' });
    expect(
      await screen.findByText('You’re helping Bible Steps stay free for everyone.'),
    ).toBeTruthy();
  });

  it('D92: a lamp in the link that this account has not collected is not shown', async () => {
    useSupportFlagOverride.setState({ override: true, storeOverride: true });
    await renderRouter(routes, { initialUrl: '/support/thanks?kind=monthly&lamp=olive' });
    expect(screen.queryByText('Olive branch')).toBeNull();
  });
});

describe('support is never offered during a lesson (D92)', () => {
  it('D92: no lesson or exercise screen links to support', () => {
    const fs = jest.requireActual<typeof import('fs')>('fs');
    const path = jest.requireActual<typeof import('path')>('path');
    const dirs = ['src/features/lesson', 'src/features/exercises', 'src/app/lesson'];
    const files = dirs.flatMap((dir) =>
      fs
        .readdirSync(dir, { recursive: true, encoding: 'utf8' })
        .filter((f) => /\.tsx?$/.test(f))
        .map((f) => path.join(dir, f)),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(fs.readFileSync(file, 'utf8')).not.toMatch(/['"`]\/support|features\/support/);
    }
  });
});
