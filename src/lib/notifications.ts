/* The phone's notifications, through expo-notifications. Reminders (R21) are local and inexact: no
   exact-alarm permission, a few minutes late is fine (D66). Challenge notifications (R40, D79) are
   pushed by the server through Expo to this phone's Expo push token. */

import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import type { ReminderPort } from '@/data/reminderSync';
import { CHALLENGE_CHANNEL } from '@/domain/push.ts';
import { log } from '@/lib/log';

/** Android channel for reminders (users can tune it in the phone's settings). */
export const REMINDER_CHANNEL = 'reminders';

const REMINDER_KIND = 'reminder';

const CHALLENGE_KIND = 'challenge';

/** Shown while the app is open, too (silent: no sound, no badge). */
export function setUpNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
  });
}

/** The Android channel, named in the app's language; calling it again renames it. */
export async function setReminderChannel(name: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
    name,
    importance: AndroidImportance.DEFAULT,
  });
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
 * or offline). The token itself is never logged (D79).
 */
export async function expoPushToken(): Promise<PushToken | null> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return null;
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
  schedule: async ({ id, at, title, body }) => {
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title, body, data: { kind: REMINDER_KIND } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: at,
        channelId: REMINDER_CHANNEL,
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
