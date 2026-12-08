import { getCalendars } from 'expo-localization';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { localDate, localDateFor, msUntilLocalMidnight, type LocalDate } from '@/domain/time.ts';

/* The app's one source of "now" (src/domain never reads the clock itself). Tests swap it. */

export type Clock = { now: () => Date; timeZone: () => string };

const HOUR = 3_600_000;

const deviceClock: Clock = {
  now: () => new Date(),
  timeZone: () =>
    getCalendars()[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC',
};

let current: Clock = deviceClock;

/** Tests: replace the clock (or part of it); `null` puts the phone's clock back. */
export function setClockForTests(clock: Partial<Clock> | null) {
  current = clock ? { ...deviceClock, ...clock } : deviceClock;
}

export function now(): Date {
  return current.now();
}

/** The phone's IANA time zone, such as Asia/Yerevan (D2). */
export function deviceTimeZone(): string {
  return current.timeZone();
}

/** Today's date in the phone's time zone; UTC if the zone is unknown. */
export function today(): LocalDate {
  const instant = now().toISOString();
  return localDateFor(instant, deviceTimeZone()) ?? localDate(instant.slice(0, 10));
}

/**
 * Today's date, kept current: it changes at local midnight and is checked again whenever the app
 * comes back to the foreground (the phone may have slept through midnight or changed zone).
 */
export function useToday(): LocalDate {
  const [day, setDay] = useState(today);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      setDay(today());
      clearTimeout(timer);
      const left = msUntilLocalMidnight(now().toISOString(), deviceTimeZone()) ?? HOUR;
      // A second past midnight; at most an hour, so a clock change can't make it miss the day.
      timer = setTimeout(refresh, Math.min(left + 1000, HOUR));
    };
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);
  return day;
}
