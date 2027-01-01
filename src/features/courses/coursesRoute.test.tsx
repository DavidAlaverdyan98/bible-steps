import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';

import TabsLayout from '@/app/(tabs)/_layout';
import CoursesTab from '@/app/(tabs)/courses';
import HomeTab from '@/app/(tabs)/index';
import { i18n } from '@/i18n';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';

jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

const routes = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': HomeTab,
  '(tabs)/courses': CoursesTab,
};

jest.setTimeout(30_000);
// Home renders cold; on a busy machine (the full test run) that takes seconds.
const SLOW = { timeout: 10_000 };

describe('Courses → Home (D106)', () => {
  beforeEach(async () => {
    useAccount.setState(SIGNED_OUT);
    useProgress.setState({ results: [] });
    useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true });
    useSettings.getState().addCourse('simple-bible', '2027-01-01T10:00:00.000Z');
    await i18n.changeLanguage('en');
  });

  it('D106: a course from Courses opens the Learn tab on its road, not a course page or a lesson', async () => {
    await renderRouter(routes, { initialUrl: '/courses' });
    await fireEvent.press(screen.getByRole('button', { name: 'Add Deeper Bible' }));
    expect(screen).toHavePathname('/');
    expect(
      await screen.findByRole('button', { name: 'Deeper Bible. Switch course' }, SLOW),
    ).toBeOnTheScreen();
    expect(useSettings.getState().homeCourseId).toBe('deeper-bible');
  });

  it('D106: Continue on a course in my courses shows that course on Home', async () => {
    useSettings.getState().addCourse('deeper-bible', '2027-01-02T10:00:00.000Z');
    useSettings.getState().setHomeCourse('deeper-bible');
    await renderRouter(routes, { initialUrl: '/courses' });
    await fireEvent.press(screen.getByRole('button', { name: 'Continue Simple Bible' }));
    expect(screen).toHavePathname('/');
    expect(
      await screen.findByRole('button', { name: 'Simple Bible. Switch course' }, SLOW),
    ).toBeOnTheScreen();
  });
});
