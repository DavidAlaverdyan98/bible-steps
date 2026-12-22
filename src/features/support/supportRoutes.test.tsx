import { Slot } from 'expo-router';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import OnboardingLayout from '@/app/onboarding/_layout';
import LanguageScreen from '@/app/onboarding/index';
import SignUpRoute from '@/app/sign-up';
import MyLampsRoute from '@/app/support/lamps';
import { i18n } from '@/i18n';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useLampChoice } from '@/state/lampChoice';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';

import { useFakeSupport } from './fakeSupportSource';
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
  'support/lamps': MyLampsRoute,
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
    useSupportFlagOverride.setState({ override: null });
    useFakeSupport.setState({ state: 'none', badgeVisible: false });
  });

  it('D92: with the flag off, My lamps does not open', async () => {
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
