// GENERATED – do not edit. Copied from src/domain/time.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* Days and dates (D2). A day is a calendar date in a time zone, starting at local midnight.
   Date arithmetic works on calendar dates only; it never adds 24 hours to an instant, so clock
   changes can't shift a day. */

/** A calendar date, YYYY-MM-DD. */
export type LocalDate = string & { readonly __brand: 'LocalDate' };

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/** A LocalDate from YYYY-MM-DD, or null if it isn't a real date. */
export function parseLocalDate(value: string): LocalDate | null {
  const m = DATE.exec(value);
  if (!m) return null;
  const [y, mo, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, day));
  const valid =
    check.getUTCFullYear() === y && check.getUTCMonth() === mo - 1 && check.getUTCDate() === day;
  return valid ? (value as LocalDate) : null;
}

/** A LocalDate from a literal known to be valid (tests, constants). Throws otherwise. */
export function localDate(value: string): LocalDate {
  const parsed = parseLocalDate(value);
  if (!parsed) throw new Error(`Not a date: ${value}`);
  return parsed;
}

type WallClock = { year: number; month: number; day: number; ms: number };

/** The local date and time of day of an instant in a zone; null for a bad instant or zone. */
function wallClock(instantIso: string, timeZone: string): WallClock | null {
  const instant = new Date(instantIso);
  if (Number.isNaN(instant.getTime())) return null;
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(instant);
  } catch {
    return null; // RangeError: unknown time zone
  }
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  const values = ['year', 'month', 'day', 'hour', 'minute', 'second'] as const;
  if (!values.every((v) => Number.isFinite(part(v)))) return null;
  const time = (part('hour') * 60 + part('minute')) * 60 + part('second');
  return {
    year: part('year'),
    month: part('month'),
    day: part('day'),
    ms: time * 1000 + instant.getUTCMilliseconds(),
  };
}

/**
 * The calendar date of an instant (ISO 8601) in an IANA time zone, such as Asia/Yerevan; null if
 * the zone is unknown or the instant isn't a valid time.
 */
export function localDateFor(instantIso: string, timeZone: string): LocalDate | null {
  const w = wallClock(instantIso, timeZone);
  if (!w) return null;
  const pad = (n: number, width = 2) => String(n).padStart(width, '0');
  return parseLocalDate(`${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}`);
}

/**
 * Wall-clock time left until the next local midnight, for timers. On the rare day a clock change
 * falls between now and midnight it is off by the change, so callers re-check when it fires.
 */
export function msUntilLocalMidnight(instantIso: string, timeZone: string): number | null {
  const w = wallClock(instantIso, timeZone);
  return w ? MS_PER_DAY - w.ms : null;
}

/** Days since 1970-01-01 for a calendar date; a plain day count, with no time zone involved.
    Fast date arithmetic for long replays (D4). */
export function dayNumber(date: LocalDate): number {
  // Reads the digits directly and uses integer arithmetic ("days from civil", H. Hinnant): no
  // strings or Dates are made, which keeps a 2,000-day replay fast.
  const digit = (i: number) => date.charCodeAt(i) - 48;
  const year = digit(0) * 1000 + digit(1) * 100 + digit(2) * 10 + digit(3);
  const month = digit(5) * 10 + digit(6);
  const day = digit(8) * 10 + digit(9);
  const y = month <= 2 ? year - 1 : year; // Years start in March here, so leap days come last.
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const dayOfYear = Math.floor((153 * ((month + 9) % 12) + 2) / 5) + day - 1;
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146_097 + dayOfEra - 719_468;
}

export function fromDayNumber(n: number): LocalDate {
  return new Date(n * MS_PER_DAY).toISOString().slice(0, 10) as LocalDate;
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return fromDayNumber(dayNumber(date) + days);
}

/** Calendar days from `from` to `to` (negative if `to` is earlier). */
export function diffDays(from: LocalDate, to: LocalDate): number {
  return dayNumber(to) - dayNumber(from);
}

export function compareLocalDate(a: LocalDate, b: LocalDate): -1 | 0 | 1 {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The instant at which the wall clock in `timeZone` shows `date` and `minuteOfDay` (minutes since
 * midnight); null for an unknown zone. A time skipped by a clock change (spring forward) lands as
 * far after the change as it would have been after midnight's offset, e.g. 02:30 → 03:30. A time
 * that happens twice (fall back) gives the first one.
 */
export function zonedInstant(
  date: LocalDate,
  minuteOfDay: number,
  timeZone: string,
): string | null {
  const wanted = dayNumber(date) * MS_PER_DAY + minuteOfDay * 60_000;
  const offsetAt = (t: number): number | null => {
    const w = wallClock(new Date(t).toISOString(), timeZone);
    if (!w) return null;
    return Date.UTC(w.year, w.month - 1, w.day) + w.ms - t;
  };
  // The zone's offsets a day before and a day after: equal on most days, different across a change.
  const before = offsetAt(wanted - MS_PER_DAY);
  const after = offsetAt(wanted + MS_PER_DAY);
  if (before === null || after === null) return null;
  const candidates = [wanted - before, wanted - after].sort((x, y) => x - y);
  const exact = candidates.find((t) => offsetAt(t) === wanted - t);
  return new Date(exact ?? wanted - Math.min(before, after)).toISOString();
}
