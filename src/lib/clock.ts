import { getCalendars } from 'expo-localization';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { clockOffset } from '@/domain/preview.ts';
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
export function useToday(
  anchor?: { serverTime: string; timeZone: string } | null,
  receivedAt?: string | null,
): LocalDate {
  // Between syncs advance the server clock by elapsed time on this phone.
  const zone = anchor?.timeZone;
  const [instant, setInstant] = useState(now);
  const shift = clockOffset(anchor, receivedAt);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      const currentTime = now();
      setInstant(currentTime);
      clearTimeout(timer);
      const left =
        msUntilLocalMidnight(
          new Date(currentTime.getTime() + shift).toISOString(),
          zone ?? deviceTimeZone(),
        ) ?? HOUR;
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
  }, [shift, zone]);
  return (
    localDateFor(new Date(instant.getTime() + shift).toISOString(), zone ?? deviceTimeZone()) ??
    today()
  );
}
