import { setClockForTests } from '@/lib/clock';
import { i18n } from '@/i18n';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { useServer } from '@/state/server';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult } from '@/state/testing';

import { startReminders } from './appReminders';
import { REMINDER_PREFIX } from './reminderSync';
import { fakeReminderPort } from './testingReminders';

const mockPhone = fakeReminderPort();

jest.mock('@/lib/notifications', () => ({
  setUpNotifications: () => undefined,
  setReminderChannel: () => Promise.resolve(),
  setChallengeChannel: () => Promise.resolve(),
  get expoReminderPort() {
    return mockPhone.port;
  },
}));

const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

describe('reminders in the app (R21)', () => {
  let stop: () => void = () => undefined;
  beforeEach(async () => {
    mockPhone.scheduled.clear();
    setClockForTests({
      now: () => new Date('2027-01-11T10:00:00Z'),
      timeZone: () => 'Asia/Yerevan',
    });
    useAccount.setState({ ...SIGNED_OUT });
    useServer.setState({ snapshot: null });
    useProgress.setState({ results: [] });
    useSettings.setState({
      ...DEFAULT_SETTINGS,
      reminders: { enabled: true, time: '19:00', asked: true },
    });
    await i18n.changeLanguage('en');
  });
  afterEach(() => {
    stop();
    setClockForTests(null);
  });

  it('R21: goal unmet: one reminder today at 19:00, in kind words', async () => {
    stop = startReminders();
    await flush();
    const today = mockPhone.notes().filter((n) => n.id === `${REMINDER_PREFIX}2027-01-11`);
    expect(today).toHaveLength(1);
    expect(today[0]?.at).toEqual(new Date('2027-01-11T15:00:00Z'));
    expect(today[0]?.title).toBe('Bible Steps');
    expect([
      'A few minutes with the Bible today?',
      'Your next step is ready whenever you are.',
      'A short lesson takes just a few minutes. Shall we?',
      "Today's step is here for you.",
    ]).toContain(today[0]?.body);
  });

  it("R21: reaching today's goal cancels today's reminder; tomorrow's stays", async () => {
    stop = startReminders();
    await flush();
    useProgress.setState({
      results: [fakeResult({ estMinutes: 10, finishedAt: '2027-01-11T09:50:00.000Z' })],
    });
    await flush();
    const ids = mockPhone.notes().map((n) => n.id);
    expect(ids).not.toContain(`${REMINDER_PREFIX}2027-01-11`);
    expect(ids).toContain(`${REMINDER_PREFIX}2027-01-12`);
  });

  it('R21: turning reminders off in Me removes them all; the time change moves them', async () => {
    stop = startReminders();
    await flush();
    useSettings.getState().setReminderTime('07:30');
    await flush();
    expect(mockPhone.notes()[0]?.at).toEqual(new Date('2027-01-12T03:30:00Z'));
    useSettings.getState().setRemindersEnabled(false);
    await flush();
    expect(mockPhone.notes()).toEqual([]);
  });

  it('R21, D91: muting and unmuting replaces all scheduled sounds without duplicate reminders', async () => {
    stop = startReminders();
    await flush();
    expect(mockPhone.notes().map((n) => n.sound)).toEqual(Array(7).fill(true));
    useSettings.getState().setSoundEffects(false);
    await flush();
    expect(mockPhone.notes().map((n) => n.sound)).toEqual(Array(7).fill(false));
    useSettings.getState().setSoundEffects(true);
    await flush();
    expect(mockPhone.notes().map((n) => n.sound)).toEqual(Array(7).fill(true));
  });

  it('R1, R21: the reminder text follows the app language', async () => {
    stop = startReminders();
    await flush();
    await i18n.changeLanguage('hy');
    useSettings.getState().setUiLanguage('hy');
    await flush();
    expect(mockPhone.notes()[0]?.body).toMatch(/[Ա-և]/);
    await i18n.changeLanguage('en');
  });
});
