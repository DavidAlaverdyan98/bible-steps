import { fireEvent, render, screen } from '@testing-library/react-native';

import { localDate } from '@/domain/time.ts';
import { i18n } from '@/i18n';
import { setClockForTests } from '@/lib/clock';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { useServer } from '@/state/server';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult, fakeServerState } from '@/state/testing';

import { MeScreen, type MeScreenProps } from './MeScreen';

// The bundled lessons are drafts, shown in development builds (D27).
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

jest.setTimeout(15000);

/** A lesson finished on a day of the week of 11 January 2027 (a Monday), in Yerevan. */
const on = (day: number, lessonId: string, sync: 'local' | 'pending' | 'accepted' = 'local') =>
  fakeResult({
    clientResultId: `${lessonId}-${day}`,
    lessonId,
    localDate: localDate(`2027-01-${day}`),
    finishedAt: `2027-01-${day}T08:04:00.000Z`,
    sync,
  });

async function me(props: Partial<MeScreenProps> = {}) {
  const onOpenSettings = jest.fn();
  await render(<MeScreen onOpenSettings={onOpenSettings} {...props} />);
  return onOpenSettings;
}

describe('Me (S10)', () => {
  beforeEach(async () => {
    // Wednesday 13 January 2027, in the afternoon.
    setClockForTests({
      now: () => new Date('2027-01-13T11:00:00Z'),
      timeZone: () => 'Asia/Yerevan',
    });
    useAccount.setState({ ...SIGNED_OUT });
    useServer.setState({ snapshot: null, lastSyncAt: null });
    useProgress.setState({ results: [], rejected: [] });
    useSettings.setState({
      ...DEFAULT_SETTINGS,
      onboardingDone: true,
      activeCourses: [
        { courseId: 'simple-bible', addedAt: '2027-01-11T08:00:00.000Z', active: true },
      ],
    });
    await i18n.changeLanguage('en');
  });
  afterEach(() => setClockForTests(null));

  it('D87: the gear and All settings open Settings', async () => {
    const onOpenSettings = await me();
    await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
    await fireEvent.press(screen.getByRole('button', { name: 'All settings' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(2);
  });

  it('R26: signed in, the profile row shows @username and Edit opens S18', async () => {
    const onOpenProfile = jest.fn();
    await me({ username: 'David_2026', avatarId: 'sunrise', onOpenProfile });
    expect(screen.getByText('@David_2026')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Edit profile' }));
    expect(onOpenProfile).toHaveBeenCalledTimes(1);
  });

  it('without an account there is no username and no Edit', async () => {
    await me();
    expect(screen.getByText('Learning on this phone')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Edit profile' })).toBeNull();
    // Nothing learned yet: no "Learning since" and a kind first line.
    expect(screen.queryByText(/^Learning since/)).toBeNull();
    expect(screen.getByLabelText('Streak: 0 days. Light your lamp with one short lesson.'));
  });

  it('R10, D71, D87: this week, Monday first; today dashed until something is done', async () => {
    useProgress.setState({ results: [on(11, 'sb-1-01'), on(12, 'sb-1-02')] });
    await me();
    expect(screen.getByLabelText('Monday: a lesson done')).toBeOnTheScreen();
    expect(screen.getByLabelText('Tuesday: a lesson done')).toBeOnTheScreen();
    expect(screen.getByLabelText('Wednesday: today, not yet')).toBeOnTheScreen();
    expect(screen.getByLabelText('Thursday: later this week')).toBeOnTheScreen();
    expect(screen.getByLabelText('Sunday: later this week')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Streak: 2 days. Your lamp is burning. Keep it lit today.'),
    ).toBeOnTheScreen();
  });

  it('D86: without an account the stats count every result on the phone', async () => {
    useProgress.setState({
      results: [on(11, 'sb-1-01'), on(12, 'sb-1-02'), on(13, 'sb-1-01')],
    });
    await me();
    expect(screen.getByLabelText('2 lessons finished')).toBeOnTheScreen();
    expect(screen.getByLabelText('12 minutes of learning')).toBeOnTheScreen();
    expect(screen.getByLabelText('Best streak: 3 days')).toBeOnTheScreen();
    expect(screen.getByText('Learning since January 2027')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Streak: 3 days. Your lamp is burning. See you tomorrow.'),
    ).toBeOnTheScreen();
  });

  it('R29, D86: signed in, the server totals plus what is not sent yet', async () => {
    useAccount.getState().signedIn('user-1', null, 'none');
    useServer.setState({
      lastSyncAt: '2027-01-13T10:00:00.000Z',
      snapshot: fakeServerState({
        serverTime: '2027-01-13T10:00:00.000Z',
        today: localDate('2027-01-13'),
        streak: { current: 0, longest: 12 },
        courses: [
          {
            courseId: 'simple-bible',
            active: true,
            currentLessonId: 'sb-1-02',
            completedLessonIds: ['sb-1-01'],
          },
        ],
        totals: { lessons: 23, minutes: 146, bestStreak: 12, firstDay: localDate('2026-12-02') },
      }),
    });
    useProgress.setState({ results: [on(13, 'sb-1-02', 'pending')] });
    await me({ username: 'david' });
    expect(screen.getByLabelText('24 lessons finished')).toBeOnTheScreen();
    expect(screen.getByLabelText('150 minutes of learning')).toBeOnTheScreen();
    expect(screen.getByLabelText('Best streak: 12 days')).toBeOnTheScreen();
    expect(screen.getByText('Learning since December 2026')).toBeOnTheScreen();
    useAccount.setState({ ...SIGNED_OUT });
  });

  it('D86: a server without totals yet shows the minutes after the next sync', async () => {
    useAccount.getState().signedIn('user-1', null, 'none');
    useServer.setState({
      lastSyncAt: '2027-01-13T10:00:00.000Z',
      snapshot: fakeServerState({ today: localDate('2027-01-13') }),
    });
    await me({ username: 'david' });
    expect(
      screen.getByLabelText('Minutes of learning: shown after the next sync'),
    ).toBeOnTheScreen();
    useAccount.setState({ ...SIGNED_OUT });
  });

  it('D86: with no totals from the server, known lessons count once and refused ones never', async () => {
    useAccount.getState().signedIn('user-1', null, 'none');
    useServer.setState({
      lastSyncAt: '2027-01-13T10:00:00.000Z',
      snapshot: fakeServerState({
        today: localDate('2027-01-13'),
        streak: { current: 1, longest: 5 },
        days: [
          {
            date: localDate('2027-01-12'),
            minutes: 4,
            sessions: 1,
            goalMinutes: 10,
            goalMet: false,
            protected: false,
          },
        ],
        courses: [
          {
            courseId: 'simple-bible',
            active: true,
            currentLessonId: 'sb-1-02',
            completedLessonIds: ['sb-1-01'],
          },
        ],
      }),
    });
    const refused = {
      ...on(10, 'sb-1-03'),
      localDate: localDate('2026-12-01'),
      sync: 'rejected' as const,
    };
    useProgress.setState({
      results: [on(12, 'sb-1-01', 'accepted'), on(13, 'sb-1-02', 'pending'), refused],
    });
    await me({ username: 'david' });
    expect(screen.getByLabelText('2 lessons finished')).toBeOnTheScreen();
    expect(screen.getByLabelText('Best streak: 5 days')).toBeOnTheScreen();
    expect(screen.queryByText(/^Learning since/)).toBeNull();
    useAccount.setState({ ...SIGNED_OUT });
  });

  it('R4: My courses shows each active course with lessons done of all', async () => {
    useProgress.setState({ results: [on(11, 'sb-1-01')] });
    await me();
    expect(screen.getByRole('header', { name: 'My courses' })).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Simple Bible: 1 of \d+ lessons$/)).toBeOnTheScreen();
  });

  it('D1, R1, R21: the three quick settings show their value and open their sheet', async () => {
    await me();
    await fireEvent.press(screen.getByRole('button', { name: 'Daily goal, 10 min' }));
    await fireEvent.press(screen.getByRole('radio', { name: /^20 min · Intense,/ }));
    expect(useSettings.getState().dailyGoal).toBe(20);
    expect(screen.getByRole('button', { name: 'Daily goal, 20 min' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Reminders, Off' }));
    expect(screen.getByRole('switch', { name: 'Reminders' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    await fireEvent.press(screen.getByRole('button', { name: 'App language, English' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Հայերեն' }));
    expect(useSettings.getState().uiLanguage).toBe('hy');
    await i18n.changeLanguage('en');
  });

  it('R21: with reminders on, the row shows their time', async () => {
    useSettings.setState({ reminders: { enabled: true, time: '19:00', asked: true } });
    await me();
    expect(screen.getByRole('button', { name: /^Reminders, 7:00\sPM$/ })).toBeOnTheScreen();
  });

  it('AGENTS #8: everything is in Armenian too', async () => {
    await i18n.changeLanguage('hy');
    useProgress.setState({ results: [on(11, 'sb-1-01')] });
    await me();
    expect(screen.getByRole('header', { name: 'Ես' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Երկուշաբթի՝ դաս է անցած')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Բոլոր կարգավորումները' })).toBeOnTheScreen();
    expect(screen.getByText('Իմ դասընթացները')).toBeOnTheScreen();
    await i18n.changeLanguage('en');
  });
});
