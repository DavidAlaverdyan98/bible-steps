/* The phone's notifications, through expo-notifications (R21; push comes in Step 4). Reminders
   are local and inexact: no exact-alarm permission, a few minutes late is fine (D66). */

import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import type { ReminderPort } from '@/data/reminderSync';
import { log } from '@/lib/log';

/** Android channel for reminders (users can tune it in the phone's settings). */
export const REMINDER_CHANNEL = 'reminders';

const REMINDER_KIND = 'reminder';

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

/** Tapping a reminder opens the app on Home (also when it starts the app). */
export function useReminderTaps(): void {
  const response = Notifications.useLastNotificationResponse();
  const pathname = usePathname();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!response) return;
    const id = response.notification.request.identifier;
    const data: unknown = response.notification.request.content.data;
    const isReminder =
      typeof data === 'object' && data !== null && 'kind' in data && data.kind === REMINDER_KIND;
    if (!isReminder || handled.current === id) return;
    handled.current = id;
    const target = reminderTapTarget(pathname);
    if (target) router.navigate(target);
    Notifications.clearLastNotificationResponse();
  }, [response, pathname]);
}
