import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import TabsLayout from '@/app/(tabs)/_layout';
import HomeTab from '@/app/(tabs)/index';
import MeTab from '@/app/(tabs)/me';
import LessonScreen from '@/app/lesson/[lessonId]';
import OnboardingLayout from '@/app/onboarding/_layout';
import CourseScreen from '@/app/onboarding/course';
import GoalScreen from '@/app/onboarding/goal';
import LanguageScreen from '@/app/onboarding/index';
import { i18n } from '@/i18n';
import { followSavedLanguage } from '@/state/language';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';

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
  'onboarding/course': CourseScreen,
  'onboarding/goal': GoalScreen,
  'lesson/[lessonId]': LessonScreen,
};

describe('onboarding', () => {
  // The root layout keeps i18next on the saved language; this test doesn't load the root layout.
  let stop: () => void;
  beforeAll(() => {
    stop = followSavedLanguage();
  });
  afterAll(() => stop());

  beforeEach(async () => {
    useProgress.setState({ results: [] });
    useSettings.setState(DEFAULT_SETTINGS);
    await i18n.changeLanguage('en');
  });

  it('R1: a new user is sent to onboarding', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen).toHavePathname('/onboarding');
  });

  it('R1: once onboarding is done, the app opens on Home', async () => {
    useSettings.setState({ onboardingDone: true });
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen).toHavePathname('/');
    expect(screen.getByText('Simple Bible')).toBeOnTheScreen();
  });

  it('R1: language → course → goal → the first lesson', async () => {
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(screen.getByRole('button', { name: 'Հայերեն' }));
    expect(i18n.language).toBe('hy');
    await fireEvent.press(screen.getByRole('button', { name: 'Հետ' }));
    await fireEvent.press(screen.getByRole('button', { name: 'English' }));
    expect(screen).toHavePathname('/onboarding/course');

    await fireEvent.press(screen.getByRole('button', { name: /^Simple Bible\./ }));
    expect(screen).toHavePathname('/onboarding/goal');
    expect(useSettings.getState().onboardingDone).toBe(false);
    expect(screen.getByRole('radio', { name: /^10 min · Steady,/ })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: /^15 min · Serious,/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start the first lesson' }));

    expect(screen).toHavePathname('/lesson/sb-1-01');
    expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen();
    const settings = useSettings.getState();
    expect(settings).toMatchObject({ uiLanguage: 'en', dailyGoal: 15, onboardingDone: true });
    expect(settings.goalHistory).toHaveLength(1);
    expect(settings.activeCourses.map((c) => c.courseId)).toEqual(['simple-bible']);
  });
});
