import { fireEvent, render, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import { env } from '@/config/env';
import { PRIVACY_URL, TERMS_URL } from '@/config/site';
import { SUPPORT_EMAIL } from '@/config/support';
import { i18n } from '@/i18n';
import { localDate } from '@/domain/time.ts';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { useServer } from '@/state/server';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { followSavedLanguage } from '@/state/language';
import { fakeResult } from '@/state/testing';

import { SettingsScreen, type SettingsScreenProps } from './SettingsScreen';

function MeScreen(props: Partial<SettingsScreenProps>) {
  return <SettingsScreen onBack={() => {}} {...props} />;
}

jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: {
    contentChannel: 'development',
    feedbackUrl: undefined,
    privacyUrl: 'https://bible.day-step.com/privacy',
    termsUrl: 'https://bible.day-step.com/terms',
  },
}));

describe('Settings (D87)', () => {
  beforeEach(async () => {
    env.contentChannel = 'development';
    useProgress.setState({ results: [fakeResult()] });
    useSettings.setState(DEFAULT_SETTINGS);
    await i18n.changeLanguage('en');
  });

  it('D101: a lesson still refused after its retry gets one line; a tap opens it', async () => {
    const held = { appVersion: '1.0.0', lastTry: '2027-01-11T10:00:00.000Z', tries: 2 };
    useAccount.getState().signedIn('user-1', null, 'none');
    useProgress.setState({ results: [fakeResult({ sync: 'pending', held })] });
    const onOpenLesson = jest.fn();
    try {
      await render(<MeScreen onOpenLesson={onOpenLesson} />);
      const line = screen.getByText(/^One lesson couldn't be saved\. Please do it again: /);
      await fireEvent.press(line);
      expect(onOpenLesson).toHaveBeenCalledWith('sb-1-01');
    } finally {
      useAccount.setState({ ...SIGNED_OUT });
    }
  });

  it('D101: a lesson held only once (its retry not yet refused) gets no line', async () => {
    const held = { appVersion: '1.0.0', lastTry: '2027-01-11T10:00:00.000Z', tries: 1 };
    useAccount.getState().signedIn('user-1', null, 'none');
    useProgress.setState({ results: [fakeResult({ sync: 'pending', held })] });
    try {
      await render(<MeScreen onOpenLesson={jest.fn()} />);
      expect(screen.queryByText(/couldn't be saved\. Please do it again/)).toBeNull();
    } finally {
      useAccount.setState({ ...SIGNED_OUT });
    }
  });

  it('R1: the language switches at once', async () => {
    await render(<MeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /^App language/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Հայերեն' }));
    expect(useSettings.getState().uiLanguage).toBe('hy');
    await i18n.changeLanguage('en');
  });

  it('R1, D99: Русский is offered with the others, each in its own language; switching keeps progress', async () => {
    const stop = followSavedLanguage();
    const results = useProgress.getState().results;
    await render(<MeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /^App language, English/ }));
    const names = ['Հայերեն', 'English', 'Русский'];
    for (const name of names) expect(screen.getByRole('button', { name })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Русский' }));
    expect(useSettings.getState().uiLanguage).toBe('ru');
    // Every text changes at once, and nothing learned is lost.
    expect(i18n.language).toBe('ru');
    expect(
      await screen.findByRole('button', { name: /^Язык приложения, Русский/ }),
    ).toBeOnTheScreen();
    expect(useProgress.getState().results).toBe(results);
    stop();
    await i18n.changeLanguage('en');
  });

  it('D1: changing the daily goal records it from today', async () => {
    await render(<MeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /^Daily goal/ }));
    await fireEvent.press(screen.getByRole('radio', { name: /^20 min · Intense,/ }));
    expect(useSettings.getState().dailyGoal).toBe(20);
    expect(useSettings.getState().goalHistory).toHaveLength(1);
  });

  it('D80: Contact us shows the support address and opens a mail to it, signed in or not', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<MeScreen />);
    expect(screen.getByText(SUPPORT_EMAIL)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: `Contact us, ${SUPPORT_EMAIL}` }));
    expect(open).toHaveBeenCalledWith(`mailto:${SUPPORT_EMAIL}?subject=Bible%20Steps`);
    open.mockRestore();
  });

  it('D80: with no mail app the address stays on screen', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no mail app'));
    await render(<MeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: `Contact us, ${SUPPORT_EMAIL}` }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(screen.getByText(SUPPORT_EMAIL)).toBeOnTheScreen();
    open.mockRestore();
  });

  it('D88: Close cancels the last reset step', async () => {
    await render(<MeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /^Reset progress/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Reset' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('Yes, delete my progress')).toBeNull();
    expect(useProgress.getState().results).toHaveLength(1);
  });

  it('Reset progress needs two confirmations', async () => {
    await render(<MeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /^Reset progress/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Reset' }));
    expect(useProgress.getState().results).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Yes, delete my progress' }));
    expect(useProgress.getState().results).toEqual([]);
  });

  it('R27, D107: Privacy policy and Terms of use open the website pages', async () => {
    const open = jest
      .spyOn(WebBrowser, 'openBrowserAsync')
      .mockResolvedValue({ type: WebBrowser.WebBrowserResultType.OPENED });
    try {
      await render(<MeScreen />);
      await fireEvent.press(screen.getByRole('button', { name: 'Privacy policy' }));
      await fireEvent.press(screen.getByRole('button', { name: 'Terms of use' }));
      expect(open.mock.calls.map(([url]) => url)).toEqual([PRIVACY_URL, TERMS_URL]);
    } finally {
      open.mockRestore();
    }
  });

  it('R27: a screen given no links hides the two rows', async () => {
    const saved = { privacyUrl: env.privacyUrl, termsUrl: env.termsUrl };
    env.privacyUrl = undefined;
    env.termsUrl = undefined;
    try {
      await render(<MeScreen />);
      expect(screen.queryByRole('button', { name: 'Privacy policy' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Terms of use' })).toBeNull();
    } finally {
      Object.assign(env, saved);
    }
  });

  it('Reset progress is not offered in production builds', async () => {
    env.contentChannel = 'production';
    await render(<MeScreen />);
    expect(screen.queryByRole('button', { name: /^Reset progress/ })).toBeNull();
    expect(screen.getByText(/production/)).toBeOnTheScreen();
  });

  it('D61: signed in, Sync status says what waits, the last save, and quietly what was refused', async () => {
    useAccount.setState({ ...SIGNED_OUT });
    await render(<MeScreen />);
    expect(screen.queryByText('Sync status')).toBeNull();

    useAccount.getState().signedIn('user-1', null, 'none');
    useProgress.setState({
      results: [fakeResult({ sync: 'pending' })],
      rejected: [{ lessonId: 'sb-1-02', localDate: localDate('2027-01-11'), flags: ['locked'] }],
    });
    useServer.setState({ lastSyncAt: null });
    await render(<MeScreen />);
    expect(screen.getByText('Sync status')).toBeOnTheScreen();
    expect(
      screen.getByText("1 lesson waiting to be saved\nNot saved yet\n1 lesson couldn't be saved"),
    ).toBeOnTheScreen();
    useAccount.setState({ ...SIGNED_OUT });
    useProgress.setState({ rejected: [] });
  });

  it('D61: with everything sent it says so, with the time of the last save', async () => {
    useAccount.getState().signedIn('user-1', null, 'none');
    useProgress.setState({ results: [fakeResult({ sync: 'accepted' })], rejected: [] });
    useServer.setState({ lastSyncAt: '2027-01-11T10:00:00.000Z' });
    await render(<MeScreen />);
    expect(screen.getByText(/^Everything is saved\s+Last saved: \w/)).toBeOnTheScreen();
    useAccount.setState({ ...SIGNED_OUT });
    useServer.setState({ lastSyncAt: null });
  });

  it('R29: Sync now syncs at once (the screen-reader way to pull down on Home)', async () => {
    useAccount.getState().signedIn('user-1', null, 'none');
    const onSyncNow = jest.fn(() => Promise.resolve());
    await render(<MeScreen onSyncNow={onSyncNow} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Sync now' }));
    expect(onSyncNow).toHaveBeenCalledTimes(1);
    useAccount.setState({ ...SIGNED_OUT });
  });

  it('R26: signed in, Profile row shows the username (or prompt) and opens S18', async () => {
    const onOpenProfile = jest.fn();
    await render(<MeScreen username={null} onOpenProfile={onOpenProfile} />);
    await fireEvent.press(screen.getByRole('button', { name: /^Profile, Choose a username/ }));
    expect(onOpenProfile).toHaveBeenCalledTimes(1);

    await render(<MeScreen username="David_2026" onOpenProfile={onOpenProfile} />);
    expect(screen.getByRole('button', { name: 'Profile, @David_2026' })).toBeOnTheScreen();
  });

  it('D37: Sound effects switch is on by default and toggles in both languages', async () => {
    await render(<MeScreen />);
    const toggle = screen.getByRole('switch', { name: 'Sound effects' });
    expect(toggle.props.value).toBe(true);
    await fireEvent(toggle, 'valueChange', false);
    expect(useSettings.getState().soundEffects).toBe(false);

    await i18n.changeLanguage('hy');
    await render(<MeScreen />);
    const hyToggle = screen.getByRole('switch', { name: 'Ձայնային էֆեկտներ' });
    expect(hyToggle.props.value).toBe(false);
    await fireEvent(hyToggle, 'valueChange', true);
    expect(useSettings.getState().soundEffects).toBe(true);
    await i18n.changeLanguage('en');
  });

  it('AGENTS #8: language and daily goal sheets offer an explicit Close button', async () => {
    await render(<MeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /^App language/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('button', { name: 'Հայերեն' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: /^Daily goal/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('radio', { name: /^20 min · Intense,/ })).toBeNull();
  });

  it('D87: signed in, the account (sign out, delete) and Blocked users are one tap away', async () => {
    const onOpenAccount = jest.fn();
    const onOpenBlocked = jest.fn();
    await render(<MeScreen onOpenAccount={onOpenAccount} onOpenBlocked={onOpenBlocked} />);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Account, Email, sign out, delete account' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Blocked users' }));
    expect(onOpenAccount).toHaveBeenCalledTimes(1);
    expect(onOpenBlocked).toHaveBeenCalledTimes(1);
  });

  it('D87: a titled screen with Back, the reminders and the developer tools when given', async () => {
    const onBack = jest.fn();
    const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
    await render(<SettingsScreen onBack={onBack} devTools={<Text>Dev panel</Text>} />);
    expect(screen.getByRole('header', { name: 'Settings' })).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: 'Reminders' })).toBeOnTheScreen();
    expect(screen.getByText('Dev panel')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
