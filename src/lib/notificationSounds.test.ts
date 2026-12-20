import * as Application from 'expo-application';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { moments } from './moments';
import {
  bundlesReminderSound,
  DEFAULT_SOUND_REMINDER_CHANNEL,
  expoReminderPort,
  REMINDER_CHANNEL,
  SILENT_REMINDER_CHANNEL,
  setReminderChannel,
  setUpNotifications,
} from './notifications';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3, LOW: 2 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
}));

jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.1.1' }));

function setNativeVersion(version: string | null): void {
  Object.assign(Application, { nativeApplicationVersion: version });
}

afterEach(() => {
  setNativeVersion('1.1.1');
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it('R21, D90, D91: scheduled reminders use a native WAV and the matching Android channel', async () => {
  const os = Platform.OS;
  try {
    Platform.OS = 'android';
    await setReminderChannel('Reminders', 'Silent reminders');
    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      REMINDER_CHANNEL,
      expect.objectContaining({ sound: 'reminder.wav' }),
    );
    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      SILENT_REMINDER_CHANNEL,
      expect.objectContaining({ sound: null }),
    );
    const note = { id: 'reminder-test', title: 'Test', body: 'Test', at: new Date(0) };
    for (const sound of [true, false]) {
      await expoReminderPort.schedule({ ...note, sound });
      expect(Notifications.scheduleNotificationAsync).toHaveBeenLastCalledWith({
        identifier: note.id,
        content: {
          title: note.title,
          body: note.body,
          data: { kind: 'reminder' },
          sound: sound ? 'reminder.wav' : false,
        },
        trigger: {
          type: 'date',
          date: note.at,
          channelId: sound ? REMINDER_CHANNEL : SILENT_REMINDER_CHANNEL,
        },
      });
    }
  } finally {
    Platform.OS = os;
  }
});

it('D90, D91: only native app 1.1.1 and later bundle the reminder WAV', () => {
  for (const v of ['1.1.1', '1.1.2', '1.2.0', '2.0', '10.0.0', '1.1.1.5']) {
    expect(bundlesReminderSound(v)).toBe(true);
  }
  for (const v of ['1.1.0', '1.0.9', '0.9.9', '1.1', '1', '', 'abc', null]) {
    expect(bundlesReminderSound(v)).toBe(false);
  }
});

it('R21, D90, D91: an older native build uses the default sound and never the missing WAV', async () => {
  const os = Platform.OS;
  try {
    Platform.OS = 'android';
    setNativeVersion('1.1.0');
    await setReminderChannel('Reminders', 'Silent reminders');
    const channels = jest.mocked(Notifications.setNotificationChannelAsync).mock.calls;
    expect(channels.map(([id]) => id)).toEqual([
      DEFAULT_SOUND_REMINDER_CHANNEL,
      SILENT_REMINDER_CHANNEL,
    ]);
    expect(channels[0]?.[1]).not.toHaveProperty('sound');
    const note = { id: 'reminder-test', title: 'Test', body: 'Test', at: new Date(0) };
    for (const sound of [true, false]) {
      await expoReminderPort.schedule({ ...note, sound });
      expect(Notifications.scheduleNotificationAsync).toHaveBeenLastCalledWith(
        expect.objectContaining({
          content: expect.objectContaining({ sound }),
          trigger: expect.objectContaining({
            channelId: sound ? DEFAULT_SOUND_REMINDER_CHANNEL : SILENT_REMINDER_CHANNEL,
          }),
        }),
      );
    }
    expect(
      JSON.stringify(jest.mocked(Notifications.scheduleNotificationAsync).mock.calls),
    ).not.toContain('reminder.wav');
  } finally {
    Platform.OS = os;
  }
});

it('R21, R40, D91: foreground reminders play once and other notices do not use the reminder cue', async () => {
  const play = jest.spyOn(moments, 'reminder');
  const onChallenge = jest.fn();
  setUpNotifications(onChallenge);
  const handler = jest.mocked(Notifications.setNotificationHandler).mock.calls[0]?.[0];
  if (!handler) throw new Error('Missing notification handler');
  for (const kind of ['reminder', 'challenge']) {
    const behavior = await handler.handleNotification({
      date: 0,
      request: {
        identifier: 'test',
        trigger: null,
        content: {
          title: null,
          subtitle: null,
          body: null,
          data: { kind },
          sound: null,
          categoryIdentifier: null,
          image: null,
          threadIdentifier: null,
        },
      },
    });
    expect(behavior.shouldPlaySound).toBe(false);
  }
  expect(play).toHaveBeenCalledTimes(1);
  expect(onChallenge).toHaveBeenCalledTimes(1);
});
