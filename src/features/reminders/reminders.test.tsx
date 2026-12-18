import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { localDate } from '@/domain/time.ts';
import { i18n } from '@/i18n';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult } from '@/state/testing';

import { ReminderOffer } from './ReminderOffer';
import { ReminderSettings } from './ReminderSettings';

const mockAsk = jest.fn<Promise<boolean>, []>();
const mockPermission = jest.fn<Promise<string>, []>();
jest.mock('@/lib/notifications', () => ({
  askNotificationPermission: () => mockAsk(),
  notificationPermission: () => mockPermission(),
}));

const day1 = fakeResult({ clientResultId: 'a', localDate: localDate('2027-01-11') });
const day2 = fakeResult({ clientResultId: 'b', localDate: localDate('2027-01-12') });
const OFFER = /^Want a gentle reminder at 7:00\sPM on days you haven't studied yet\?$/;

describe('S17 reminder offer (R21, D66)', () => {
  beforeEach(async () => {
    mockAsk.mockReset();
    mockPermission.mockResolvedValue('undetermined');
    useAccount.setState({ ...SIGNED_OUT });
    useSettings.setState({ ...DEFAULT_SETTINGS });
    await i18n.changeLanguage('en');
  });

  it('D66: not after lessons on the first day', async () => {
    useProgress.setState({ results: [day1] });
    await render(<ReminderOffer result={day1} />);
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  it('R21: after the first lesson of the second day, Yes asks the phone and turns reminders on', async () => {
    useProgress.setState({ results: [day1, day2] });
    mockAsk.mockResolvedValue(true);
    await render(<ReminderOffer result={day2} />);
    expect(screen.getByRole('header', { name: OFFER })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Yes, remind me' }));
    expect(mockAsk).toHaveBeenCalledTimes(1);
    expect(useSettings.getState().reminders).toEqual({ enabled: true, time: '19:00', asked: true });
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  it('R21: if the phone says no, reminders stay off and S17 is not shown again', async () => {
    useProgress.setState({ results: [day1, day2] });
    mockAsk.mockResolvedValue(false);
    await render(<ReminderOffer result={day2} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Yes, remind me' }));
    expect(useSettings.getState().reminders).toEqual({
      enabled: false,
      time: '19:00',
      asked: true,
    });
  });

  it('D66: Not now never asks the phone and is final', async () => {
    useProgress.setState({ results: [day1, day2] });
    await render(<ReminderOffer result={day2} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(mockAsk).not.toHaveBeenCalled();
    expect(useSettings.getState().reminders.asked).toBe(true);
    await render(<ReminderOffer result={day2} />);
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  it('D66: never after Practice', async () => {
    const practice = fakeResult({
      clientResultId: 'c',
      kind: 'practice',
      lessonId: null,
      localDate: localDate('2027-01-12'),
    });
    useProgress.setState({ results: [day1, day2, practice] });
    await render(<ReminderOffer result={practice} />);
    expect(screen.queryByText(OFFER)).toBeNull();
  });

  it('R21: in Armenian, with the Armenian question mark', async () => {
    await i18n.changeLanguage('hy');
    useProgress.setState({ results: [day1, day2] });
    await render(<ReminderOffer result={day2} />);
    expect(screen.getByText(/Ցանկանո՞ւմ եք մեղմ հիշեցում ստանալ ժամը 19:00-ին/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Ոչ հիմա' })).toBeOnTheScreen();
    await i18n.changeLanguage('en');
  });
});

describe('Me → Reminders (S10, R21)', () => {
  beforeEach(async () => {
    mockAsk.mockReset();
    mockPermission.mockResolvedValue('undetermined');
    useSettings.setState({ ...DEFAULT_SETTINGS });
    await i18n.changeLanguage('en');
  });

  it('R21: turning reminders on asks the phone; then the time can be changed (default 19:00, shown as 7:00 PM in English, D68)', async () => {
    mockAsk.mockResolvedValue(true);
    await render(<ReminderSettings />);
    await fireEvent(screen.getByRole('switch', { name: 'Reminders' }), 'valueChange', true);
    expect(useSettings.getState().reminders.enabled).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: /^Reminder time, 7:00\sPM$/ }));
    await fireEvent.press(screen.getByRole('radio', { name: /^7:30\sAM,/ }));
    expect(useSettings.getState().reminders.time).toBe('07:30');
    expect(screen.getByRole('button', { name: /^Reminder time, 7:30\sAM$/ })).toBeOnTheScreen();
  });

  it('R21: turning them off needs no question', async () => {
    useSettings.setState({
      ...DEFAULT_SETTINGS,
      reminders: { enabled: true, time: '19:00', asked: true },
    });
    mockPermission.mockResolvedValue('granted');
    await render(<ReminderSettings />);
    await fireEvent(screen.getByRole('switch', { name: 'Reminders' }), 'valueChange', false);
    expect(mockAsk).not.toHaveBeenCalled();
    expect(useSettings.getState().reminders.enabled).toBe(false);
    expect(screen.queryByRole('button', { name: /^Reminder time/ })).toBeNull();
  });

  it("R21: blocked in the phone's settings, Me says so and opens them", async () => {
    mockPermission.mockResolvedValue('denied');
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<ReminderSettings />);
    expect(
      await screen.findByText("Notifications for Bible Steps are off in your phone's settings."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Open settings' }));
    expect(open).toHaveBeenCalled();
  });

  it('AGENTS #8: reminder time sheet has an explicit Close button', async () => {
    useSettings.setState({
      ...DEFAULT_SETTINGS,
      reminders: { enabled: true, time: '19:00', asked: true },
    });
    mockPermission.mockResolvedValue('granted');
    await render(<ReminderSettings />);
    await fireEvent.press(screen.getByRole('button', { name: /^Reminder time, 7:00\sPM$/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('radio', { name: /^7:30\sAM,/ })).toBeNull();
  });
});
