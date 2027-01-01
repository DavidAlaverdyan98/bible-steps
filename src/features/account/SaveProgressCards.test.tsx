import { fireEvent, render, screen } from '@testing-library/react-native';

import { i18n } from '@/i18n';
import { now } from '@/lib/clock';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult } from '@/state/testing';

import {
  GuestLine,
  SaveProgressCard,
  SavedLessonsNote,
  SignUpReminderCard,
} from './SaveProgressCards';
import { startSignUpReminder } from './signUpGate';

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

const DAY = 24 * 3_600_000;
const daysAgo = (d: number) => new Date(now().getTime() - d * DAY).toISOString();

describe('save your progress (D104)', () => {
  beforeEach(async () => {
    useAccount.setState(SIGNED_OUT);
    useProgress.setState({ results: [fakeResult()] });
    useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true });
    await i18n.changeLanguage('en');
  });

  it('D104: the Home reminder shows a week after "Not now", and "Not now" puts it off a week', async () => {
    useSettings.setState({ signUpAskedAt: daysAgo(8) });
    const onSignUp = jest.fn();
    await render(<SignUpReminderCard onSignUp={onSignUp} />);
    expect(screen.getByRole('header', { name: 'Save your progress' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Save my progress' }));
    expect(onSignUp).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('header', { name: 'Save your progress' })).toBeNull();
    expect(Date.parse(useSettings.getState().signUpAskedAt ?? '')).toBeGreaterThan(
      Date.parse(daysAgo(1)),
    );
  });

  it('D104: no reminder within the week, before S11 was offered, or when signed in', async () => {
    useSettings.setState({ signUpAskedAt: daysAgo(3) });
    const view = await render(<SignUpReminderCard onSignUp={jest.fn()} />);
    expect(screen.queryByText('Save my progress')).toBeNull();
    useSettings.setState({ signUpAskedAt: null });
    await view.rerender(<SignUpReminderCard onSignUp={jest.fn()} />);
    expect(screen.queryByText('Save my progress')).toBeNull();
    useSettings.setState({ signUpAskedAt: daysAgo(30) });
    useAccount.setState({ ...SIGNED_OUT, userId: 'user-1', consent: 'none' });
    await view.rerender(<SignUpReminderCard onSignUp={jest.fn()} />);
    expect(screen.queryByText('Save my progress')).toBeNull();
  });

  it('D104: Me says what happens to progress without an account', async () => {
    const onSignUp = jest.fn();
    await render(<SaveProgressCard onSignUp={onSignUp} />);
    expect(
      screen.getByText(
        'Without an account, your progress is only on this phone. If you delete the app, it’s lost.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Save my progress' }));
    expect(onSignUp).toHaveBeenCalled();
  });

  it('D104: an existing account sees one friendly line before old lessons are sent', async () => {
    useAccount.setState({
      ...SIGNED_OUT,
      userId: 'user-1',
      consent: 'none',
      savedLessonsNote: true,
    });
    const onOk = jest.fn();
    await render(<SavedLessonsNote onOk={onOk} />);
    expect(screen.getByRole('header', { name: 'Welcome back!' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenCalled();
  });

  it('D104: the same cards in Armenian and Russian', async () => {
    useSettings.setState({ signUpAskedAt: daysAgo(8) });
    await i18n.changeLanguage('hy');
    const view = await render(<SignUpReminderCard onSignUp={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Ոչ հիմա' })).toBeOnTheScreen();
    await i18n.changeLanguage('ru');
    await view.rerender(<SignUpReminderCard onSignUp={jest.fn()} />);
    expect(screen.getByRole('button', { name: 'Не сейчас' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Сохранить прогресс' })).toBeOnTheScreen();
  });

  it('D106: a guest sees one line on Home: progress is only on this phone', async () => {
    await render(<GuestLine />);
    expect(screen.getByText('As a guest, your progress is only on this phone.')).toBeOnTheScreen();
  });

  it('D106: the line hides while the weekly card shows (it says so already) and when signed in', async () => {
    useSettings.setState({ signUpAskedAt: daysAgo(8) });
    const view = await render(<GuestLine />);
    expect(screen.queryByText('As a guest, your progress is only on this phone.')).toBeNull();
    useSettings.setState({ signUpAskedAt: null });
    useAccount.setState({ ...SIGNED_OUT, userId: 'user-1', consent: 'none' });
    await view.rerender(<GuestLine />);
    expect(screen.queryByText('As a guest, your progress is only on this phone.')).toBeNull();
  });

  it('D106: the first finished lesson starts the weekly reminder once, with no sign-up screen', () => {
    expect(useSettings.getState().signUpAskedAt).toBeNull();
    startSignUpReminder();
    expect(useSettings.getState().signUpAskedAt).not.toBeNull();
    const earlier = daysAgo(3);
    useSettings.setState({ signUpAskedAt: earlier });
    startSignUpReminder();
    expect(useSettings.getState().signUpAskedAt).toBe(earlier);
  });
});
