// GENERATED – do not edit. Copied from src/domain/week.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { addDays, compareLocalDate, dayNumber, type LocalDate } from './time.ts';

/** D87: the seven days of the Monday-first week that holds `today`. */
export function weekOf(today: LocalDate): LocalDate[] {
  // Day 0 (1970-01-01) was a Thursday: index 3 in a week that starts on Monday.
  const fromMonday = (((dayNumber(today) + 3) % 7) + 7) % 7;
  const monday = addDays(today, -fromMonday);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/**
 * `lit`: a finished lesson or Practice that day (R10, D71). `today`: nothing yet today (a dashed
 * lamp, never a warning). `unlit`: an earlier day without one. `ahead`: later this week.
 */
export type WeekLampState = 'lit' | 'unlit' | 'today' | 'ahead';
export type WeekLamp = { date: LocalDate; state: WeekLampState; isToday: boolean };

/** D87: Me's row of seven small lamps, Monday to Sunday. */
export function weekLamps(today: LocalDate, studied: (date: LocalDate) => boolean): WeekLamp[] {
  return weekOf(today).map((date) => {
    const state: WeekLampState = studied(date)
      ? 'lit'
      : date === today
        ? 'today'
        : compareLocalDate(date, today) < 0
          ? 'unlit'
          : 'ahead';
    return { date, state, isToday: date === today };
  });
}
