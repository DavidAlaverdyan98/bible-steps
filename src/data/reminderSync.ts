/* Keeps the scheduled reminders in step with the settings and today's goal (R21, D66). The
   notifications themselves go through a port, so this runs in tests without a phone. */

import { reminderSchedule, type ReminderSettings } from '@/domain/reminders.ts';
import type { LocalDate } from '@/domain/time.ts';
import { err, ok, type Result } from '@/lib/result';

/** Every reminder this app schedules has an ID that starts with this; nothing else is touched. */
export const REMINDER_PREFIX = 'reminder-';

export type ReminderNote = { id: string; at: Date; title: string; body: string; sound: boolean };

export type ReminderPort = {
  /** The notifications may be shown (the user allowed them). */
  permitted: () => Promise<boolean>;
  scheduledIds: () => Promise<string[]>;
  cancel: (id: string) => Promise<void>;
  schedule: (note: ReminderNote) => Promise<void>;
};

export type ReminderInput = {
  now: Date;
  timeZone: string;
  settings: ReminderSettings;
  sound: boolean;
  /** D71: today already has a finished lesson or Practice. */
  studiedToday: boolean;
  text: (date: LocalDate) => { title: string; body: string };
};

export type RescheduleError = 'not-permitted' | 'failed';

/**
 * R21: cancels this app's reminders, then schedules the next ones. Off or not permitted: none
 * stay. Returns how many are scheduled.
 */
export async function rescheduleReminders(
  port: ReminderPort,
  input: ReminderInput,
): Promise<Result<number, RescheduleError>> {
  try {
    const ours = (await port.scheduledIds()).filter((id) => id.startsWith(REMINDER_PREFIX));
    for (const id of ours) await port.cancel(id);
    if (!input.settings.enabled) return ok(0);
    if (!(await port.permitted())) return err('not-permitted');
    const slots = reminderSchedule(
      input.now.toISOString(),
      input.timeZone,
      input.settings,
      input.studiedToday,
    );
    for (const slot of slots) {
      await port.schedule({
        id: `${REMINDER_PREFIX}${slot.date}`,
        at: new Date(slot.at),
        sound: input.sound,
        ...input.text(slot.date),
      });
    }
    return ok(slots.length);
  } catch {
    return err('failed');
  }
}

/**
 * One reschedule at a time; a request during one runs once more after it, with fresh input, so
 * the last change always wins.
 */
export function createReminderScheduler(
  port: ReminderPort,
  input: () => ReminderInput,
  onDone: (result: Result<number, RescheduleError>) => void = () => undefined,
) {
  let running: Promise<void> | null = null;
  let again = false;
  const run = (): Promise<void> => {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        onDone(await rescheduleReminders(port, input()));
      } while (again);
      running = null;
    })();
    return running;
  };
  return { run };
}
