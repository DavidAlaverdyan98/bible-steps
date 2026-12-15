// GENERATED – do not edit. Copied from src/domain/reminders.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* Gentle reminders (R21, D66). The phone schedules them; nothing here touches notifications. */

import {
  REMINDER_DAYS_AHEAD,
  REMINDER_EARLIEST,
  REMINDER_LATEST,
  REMINDER_STEP_MINUTES,
} from './config.ts';
import { addDays, dayNumber, type LocalDate, localDateFor, zonedInstant } from './time.ts';

export type ReminderSettings = {
  /** R21: reminders can be turned off. */
  readonly enabled: boolean;
  /** R21: local wall-clock time, HH:MM. */
  readonly time: string;
};

export type ReminderSlot = { readonly date: LocalDate; readonly at: string };

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Minutes since midnight for HH:MM, or null if it isn't a time of day. */
export function minuteOfDay(time: string): number | null {
  const m = TIME.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** D66: the times the chooser offers, in order. */
export function reminderTimeOptions(): string[] {
  const from = minuteOfDay(REMINDER_EARLIEST) ?? 0;
  const to = minuteOfDay(REMINDER_LATEST) ?? 0;
  const pad = (n: number) => String(n).padStart(2, '0');
  const out: string[] = [];
  for (let t = from; t <= to; t += REMINDER_STEP_MINUTES) {
    out.push(`${pad(Math.floor(t / 60))}:${pad(t % 60)}`);
  }
  return out;
}

/**
 * R21, D66: the next reminders, at most one per local day, for `REMINDER_DAYS_AHEAD` days. Today
 * is included only if no lesson or Practice was finished today (D71) and the time is still ahead;
 * otherwise the days start tomorrow. Off, a bad time or an unknown zone: none.
 */
export function reminderSchedule(
  nowIso: string,
  timeZone: string,
  settings: ReminderSettings,
  studiedToday: boolean,
): ReminderSlot[] {
  const minute = minuteOfDay(settings.time);
  const today = localDateFor(nowIso, timeZone);
  if (!settings.enabled || minute === null || !today) return [];
  const now = new Date(nowIso).getTime();
  const slots: ReminderSlot[] = [];
  for (let i = 0; slots.length < REMINDER_DAYS_AHEAD && i <= REMINDER_DAYS_AHEAD; i += 1) {
    const date = addDays(today, i);
    if (i === 0 && studiedToday) continue;
    const at = zonedInstant(date, minute, timeZone);
    if (!at) return [];
    if (new Date(at).getTime() <= now) continue;
    slots.push({ date, at });
  }
  return slots;
}

/** D66: which of `count` kind lines a day's reminder uses; changes daily, with no randomness. */
export function reminderLine(date: LocalDate, count: number): number {
  return count > 0 ? ((dayNumber(date) % count) + count) % count : 0;
}

/**
 * D66: S17 is offered after a finished lesson on the second distinct local day with a finished
 * lesson (or any later one, e.g. after an app update), once only.
 */
export function shouldOfferReminders(
  lessonDays: readonly LocalDate[],
  alreadyAsked: boolean,
): boolean {
  return !alreadyAsked && new Set(lessonDays).size >= 2;
}
