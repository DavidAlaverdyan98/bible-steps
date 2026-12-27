/* The phone's notifications, through expo-notifications. Reminders (R21) are local and inexact: no
   exact-alarm permission, a few minutes late is fine (D66). Challenge notifications (R40, D79) are
   pushed by the server through Expo to this phone's Expo push token. */

import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import type { ReminderPort } from '@/data/reminderSync';
import { CHALLENGE_CHANNEL } from '@/domain/push.ts';
import { inExpoGo } from '@/lib/expoGo';
import { log } from '@/lib/log';
import { moments } from '@/lib/moments';

// Android cannot replace the sound of an existing channel, including the original 'reminders'.
export const REMINDER_CHANNEL = 'reminders-lamp';
export const SILENT_REMINDER_CHANNEL = 'reminders-silent';
/** The original channel, with the phone's default sound: used by builds without the WAV. */
export const DEFAULT_SOUND_REMINDER_CHANNEL = 'reminders';
const REMINDER_SOUND = 'reminder.wav';

/** The first native app version that bundles `reminder.wav` (D90, D91). */
const REMINDER_SOUND_SINCE = [1, 1, 1] as const;

/**
 * True if a native app of this version bundles `reminder.wav`. Older builds (and unknown versions)
 * get the default sound, so expo-notifications never looks for a file the app doesn't have.
 */
export function bundlesReminderSound(nativeVersion: string | null): boolean {
  if (!nativeVersion) return false;
  const parts = nativeVersion.split('.').map((p) => Number.parseInt(p, 10));
  for (const [i, min] of REMINDER_SOUND_SINCE.entries()) {
    const part = parts[i] ?? 0;
    if (Number.isNaN(part)) return false;
    if (part !== min) return part > min;
  }
  return true;
}

function hasReminderSound(): boolean {
  return bundlesReminderSound(Application.nativeApplicationVersion);
}

const REMINDER_KIND = 'reminder';

const CHALLENGE_KIND = 'challenge';

/** In the foreground the app plays the cue once. The OS handles background delivery. */
export function setUpNotifications(onChallenge?: () => void): void {
  Notifications.setNotificationHandler({
    handleNotification: ({ request }) => {
      const kind = request.content.data?.kind;
      if (kind === REMINDER_KIND) moments.reminder();
      // The push carries no event subtype. Refresh once and let confirmed changes pick the cue.
      if (kind === CHALLENGE_KIND) onChallenge?.();
      return Promise.resolve({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      });
    },
  });
}

/** The Android channel, named in the app's language; calling it again renames it. */
export async function setReminderChannel(name: string, silentName: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  // A channel keeps its first sound, so 'reminders-lamp' is only made once the WAV is bundled.
  const audible = hasReminderSound()
    ? Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
        name,
        importance: AndroidImportance.DEFAULT,
        sound: REMINDER_SOUND,
      })
    : Notifications.setNotificationChannelAsync(DEFAULT_SOUND_REMINDER_CHANNEL, {
        name,
        importance: AndroidImportance.DEFAULT,
      });
  await Promise.all([
    audible,
    Notifications.setNotificationChannelAsync(SILENT_REMINDER_CHANNEL, {
      name: silentName,
      importance: AndroidImportance.LOW,
      sound: null,
    }),
  ]);
}

/** The challenge channel, named in the app's language. */
export async function setChallengeChannel(name: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHALLENGE_CHANNEL, {
    name,
    importance: AndroidImportance.DEFAULT,
  });
}

export type PushToken = { token: string; platform: 'ios' | 'android' };

/**
 * R40: this phone's Expo push token, or null (no permission, no Firebase/APNs setup in this build,
 * offline, or Expo Go, whose push token would belong to Expo Go, D94). The token itself is never
 * logged (D79).
 */
export async function expoPushToken(): Promise<PushToken | null> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;
  if (inExpoGo()) return null;
  const extra: unknown = Constants.expoConfig?.extra;
  const projectId =
    typeof extra === 'object' &&
    extra !== null &&
    'eas' in extra &&
    typeof extra.eas === 'object' &&
    extra.eas !== null &&
    'projectId' in extra.eas &&
    typeof extra.eas.projectId === 'string'
      ? extra.eas.projectId
      : undefined;
  if (!projectId) return null;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return { token: data, platform: Platform.OS };
  } catch {
    log.warn('No push token for this phone');
    return null;
  }
}

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';

export async function notificationPermission(): Promise<NotificationPermission> {
  const status = await Notifications.getPermissionsAsync();
  if (status.granted) return 'granted';
  return status.canAskAgain ? 'undetermined' : 'denied';
}

/** Asks the system once if it still may; true if notifications are allowed afterwards. */
export async function askNotificationPermission(): Promise<boolean> {
  try {
    const now = await Notifications.getPermissionsAsync();
    if (now.granted) return true;
    if (!now.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    log.warn('Notification permission could not be asked');
    return false;
  }
}

export const expoReminderPort: ReminderPort = {
  permitted: async () => (await Notifications.getPermissionsAsync()).granted,
  scheduledIds: async () =>
    (await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier),
  cancel: (id) => Notifications.cancelScheduledNotificationAsync(id),
  schedule: async ({ id, at, title, body, sound }) => {
    const custom = hasReminderSound();
    const audibleChannel = custom ? REMINDER_CHANNEL : DEFAULT_SOUND_REMINDER_CHANNEL;
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: {
        title,
        body,
        // true is the phone's default sound.
        sound: sound ? (custom ? REMINDER_SOUND : true) : false,
        data: { kind: REMINDER_KIND },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        channelId: sound ? audibleChannel : SILENT_REMINDER_CHANNEL,
      },
    });
  },
};

/** A reminder was tapped: these screens are left alone, so no lesson in progress is lost. */
const BUSY = ['/lesson', '/practice', '/onboarding', '/sign-up'];

/** The address a tapped reminder leads to from `pathname`, or null to stay. */
export function reminderTapTarget(pathname: string): '/' | null {
  return BUSY.some((p) => pathname.startsWith(p)) || pathname === '/' ? null : '/';
}

/** A tapped notification leads Home, or to one challenge (S23). */
export type TapTarget = { to: 'home' } | { to: 'challenge'; id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where a tapped notification with this data leads from `pathname`, or null to stay: a reminder
 * opens Home (D66), a challenge notification opens that challenge (R40, D79); never while a
 * lesson, Practice, onboarding or sign-up is open.
 */
export function tapTarget(data: unknown, pathname: string): TapTarget | null {
  if (typeof data !== 'object' || data === null || !('kind' in data)) return null;
  if (data.kind === REMINDER_KIND) return reminderTapTarget(pathname) ? { to: 'home' } : null;
  if (data.kind !== CHALLENGE_KIND || !('challengeId' in data)) return null;
  const id = data.challengeId;
  if (typeof id !== 'string' || !UUID.test(id)) return null;
  if (BUSY.some((p) => pathname.startsWith(p)) || pathname === `/challenge/${id}`) return null;
  return { to: 'challenge', id };
}

/** Taps on reminders and challenge notifications (also when the tap starts the app). */
export function useNotificationTaps(): void {
  const response = Notifications.useLastNotificationResponse();
  const pathname = usePathname();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!response) return;
    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const target = tapTarget(response.notification.request.content.data, pathname);
    if (target?.to === 'home') router.navigate('/');
    if (target?.to === 'challenge') {
      router.navigate({ pathname: '/challenge/[id]', params: { id: target.id } });
    }
    Notifications.clearLastNotificationResponse();
  }, [response, pathname]);
}
