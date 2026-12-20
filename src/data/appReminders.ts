import { studiedOn } from '@/domain/preview.ts';
import { reminderLine } from '@/domain/reminders.ts';
import { visibleTo } from '@/domain/ownership.ts';
import { i18n } from '@/i18n';
import { deviceTimeZone, now, today } from '@/lib/clock';
import { log } from '@/lib/log';
import {
  expoReminderPort,
  setChallengeChannel,
  setReminderChannel,
  setUpNotifications,
} from '@/lib/notifications';
import { useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { useServer } from '@/state/server';
import { useSettings } from '@/state/settings';

import { createReminderScheduler, type ReminderInput } from './reminderSync';
import { appSyncSources } from './syncSources';

/** D66: the kind lines a reminder may say, one per day (keys under `reminders.lines`). */
export const REMINDER_LINES = ['0', '1', '2', '3'] as const;

/** R21, D71: a lesson or Practice was finished today, by the same results Home counts (R29). */
function studiedToday(): boolean {
  const results = visibleTo(useProgress.getState().results, useAccount.getState().userId);
  return studiedOn(useServer.getState().snapshot, results, today());
}

function input(): ReminderInput {
  return {
    now: now(),
    timeZone: deviceTimeZone(),
    settings: useSettings.getState().reminders,
    sound: useSettings.getState().soundEffects,
    studiedToday: studiedToday(),
    text: (date) => ({
      title: i18n.t('reminders.title'),
      body: i18n.t(
        `reminders.lines.${REMINDER_LINES[reminderLine(date, REMINDER_LINES.length)] ?? '0'}`,
      ),
    }),
  };
}

/**
 * R21: starts the reminders. They are rescheduled now, whenever the app comes to the front, and
 * whenever something that decides them changes: the reminder settings, the goal, the app language,
 * a finished lesson or Practice, or the server's numbers. Returns the function that stops it.
 */
export function startReminders(onChallenge?: () => void): () => void {
  setUpNotifications(onChallenge);
  const scheduler = createReminderScheduler(expoReminderPort, input, (result) => {
    if (!result.ok && result.error === 'failed') log.warn('Reminders could not be scheduled');
  });
  const run = () => {
    // R40: the challenge channel is named here too, so both follow the app language.
    void setChallengeChannel(i18n.t('push.channel')).catch(() =>
      log.warn('The challenge channel could not be set'),
    );
    void setReminderChannel(i18n.t('reminders.channel'), i18n.t('reminders.silentChannel'))
      .catch(() => log.warn('The reminder channel could not be set'))
      .then(scheduler.run);
  };
  run();
  const stops = [
    appSyncSources.onForeground(run),
    useSettings.subscribe((s, before) => {
      if (
        s.reminders !== before.reminders ||
        s.soundEffects !== before.soundEffects ||
        s.goalHistory !== before.goalHistory ||
        s.uiLanguage !== before.uiLanguage
      ) {
        run();
      }
    }),
    useProgress.subscribe((s, before) => {
      if (s.results !== before.results) run();
    }),
    useServer.subscribe((s, before) => {
      if (s.snapshot !== before.snapshot) run();
    }),
  ];
  return () => stops.forEach((stop) => stop());
}
