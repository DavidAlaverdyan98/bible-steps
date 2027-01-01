import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { router } from 'expo-router';

import TabsLayout from '@/app/(tabs)/_layout';
import HomeTab from '@/app/(tabs)/index';
import MeTab from '@/app/(tabs)/me';
import LessonScreen from '@/app/lesson/[lessonId]';
import OnboardingLayout from '@/app/onboarding/_layout';
import LanguageScreen from '@/app/onboarding/index';
import SignUpRoute from '@/app/sign-up';
import { DEFAULT_GOAL } from '@/domain/config.ts';
import { i18n } from '@/i18n';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { followSavedLanguage } from '@/state/language';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';

// A build without accounts (D44): the start page offers only "Continue as a guest".
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

const routes = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': HomeTab,
  '(tabs)/me': MeTab,
  'onboarding/_layout': OnboardingLayout,
  'onboarding/index': LanguageScreen,
  'sign-up': SignUpRoute,
  'lesson/[lessonId]': LessonScreen,
};

jest.setTimeout(30_000);
// Home renders cold; on a busy machine (the full test run) that takes seconds.
const SLOW = { timeout: 10_000 };

describe('onboarding', () => {
  // The root layout keeps i18next on the saved language; this test doesn't load the root layout.
  let stop: () => void;
  beforeAll(() => {
    stop = followSavedLanguage();
  });
  afterAll(() => stop());

  beforeEach(async () => {
    useAccount.setState(SIGNED_OUT);
    useProgress.setState({ results: [] });
    useSettings.setState(DEFAULT_SETTINGS);
    await i18n.changeLanguage('en');
  });

  it('R1: a new user is sent to onboarding', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen).toHavePathname('/onboarding');
  });

  it('R1, D106: once onboarding is done, the app opens on Home', async () => {
    useSettings.setState({ onboardingDone: true });
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen).toHavePathname('/');
    expect(screen.getByText('Simple Bible')).toBeOnTheScreen();
  });

  it('D106: language → start page → "Continue as a guest" → Home, with no questions and no lesson', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(screen.getByRole('button', { name: 'English' }));

    expect(screen).toHavePathname('/sign-up');
    expect(screen.getByRole('header', { name: 'Welcome to Bible Steps' })).toBeOnTheScreen();
    expect(screen.getByText('As a guest, your progress is only on this phone.')).toBeOnTheScreen();
    // No accounts in this build: no sign-in buttons, no boxes.
    expect(screen.queryByRole('button', { name: /Google/ })).toBeNull();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue as a guest' }));

    expect(screen).toHavePathname('/');
    expect(
      await screen.findByRole('button', { name: 'Simple Bible. Switch course' }, SLOW),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Continue: / })).toBeOnTheScreen();
    // Android's Back leaves the app: nothing of onboarding is left behind Home.
    expect(router.canGoBack()).toBe(false);
    const settings = useSettings.getState();
    expect(settings).toMatchObject({
      uiLanguage: 'en',
      dailyGoal: DEFAULT_GOAL,
      onboardingDone: true,
    });
    expect(settings.goalHistory).toEqual([]);
    expect(settings.activeCourses.map((c) => c.courseId)).toEqual(['simple-bible']);
    expect(useProgress.getState().results).toEqual([]);
  });

  it('R1, D106: choosing Armenian switches the app and opens the start page in Armenian', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(screen.getByRole('button', { name: 'Հայերեն' }));
    expect(i18n.language).toBe('hy');
    expect(screen).toHavePathname('/sign-up');
    expect(screen.getByRole('button', { name: 'Շարունակել որպես հյուր' })).toBeOnTheScreen();
  });

  it('D106: signed in on a phone where onboarding never ended: Home, with Simple Bible', async () => {
    useAccount.setState({ ...SIGNED_OUT, userId: 'user-1', consent: 'none', checked: true });
    await renderRouter(routes, { initialUrl: '/' });
    expect(
      await screen.findByRole('button', { name: 'Simple Bible. Switch course' }, SLOW),
    ).toBeOnTheScreen();
    expect(useSettings.getState().onboardingDone).toBe(true);
    expect(useSettings.getState().activeCourses.map((c) => c.courseId)).toEqual(['simple-bible']);
  });
});
