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

/**
 * The calendar date of an instant (ISO 8601) in an IANA time zone, such as Asia/Yerevan; null if
 * the zone is unknown or the instant isn't a valid time.
 */
export function localDateFor(instantIso: string, timeZone: string): LocalDate | null {
  const instant = new Date(instantIso);
  if (Number.isNaN(instant.getTime())) return null;
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(instant);
  } catch {
    return null; // RangeError: unknown time zone
  }
  const part = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return localDate(
    `${String(part.year).padStart(4, '0')}-${String(part.month)}-${String(part.day)}`,
  );
}

/** Days since 1970-01-01 for a calendar date; a plain day count, with no time zone involved. */
function dayNumber(date: LocalDate): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) / MS_PER_DAY;
}

function fromDayNumber(n: number): LocalDate {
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
