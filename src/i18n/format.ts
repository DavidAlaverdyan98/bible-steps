import type { LocalDate } from '@/domain/time.ts';
import { LANGUAGE_INFO, type Lang } from '@/domain/languages.ts';

/** D68, D99: the Intl locale for each app language. */
export function localeFor(lang: Lang): string {
  return LANGUAGE_INFO[lang].locale;
}

/** D68: 12-hour clock in English, 24-hour in Armenian and Russian. */
const hour12 = (lang: Lang) => LANGUAGE_INFO[lang].hour12;

/** A calendar date written out for people, e.g. "January 11, 2027" (S16). */
export function formatLongDate(date: LocalDate, lang: Lang): string {
  const [y, m, d] = date.split('-').map(Number);
  const utc = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  return new Intl.DateTimeFormat(localeFor(lang), { dateStyle: 'long', timeZone: 'UTC' }).format(
    utc,
  );
}

/** The month keys of `me.sinceMonth`, January first. */
export const SINCE_MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
] as const;

/**
 * Me, "Learning since" (D86): the month's key and the year. The month's words come from the strings,
 * because Armenian joins "from" to the month itself ("դեկտեմբերից"), which a date formatter can't do.
 */
export function sinceMonth(date: LocalDate): {
  month: (typeof SINCE_MONTHS)[number];
  year: string;
} {
  const [y, m] = date.split('-');
  return { month: SINCE_MONTHS[Number(m) - 1] ?? 'jan', year: y ?? '' };
}

/** A time of day given as HH:MM, e.g. "7:00 PM" or "19:00" (reminders). */
export function formatTime(time: string, lang: Lang): string {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m) return time;
  const at = new Date(Date.UTC(2000, 0, 1, Number(m[1]), Number(m[2])));
  return new Intl.DateTimeFormat(localeFor(lang), {
    hour: 'numeric',
    minute: '2-digit',
    hour12: hour12(lang),
    timeZone: 'UTC',
  })
    .format(at)
    .replace(/^(\d):/, hour12(lang) ? '$1:' : '0$1:');
}

/** A moment (ISO string) with its date and time, in the phone's time zone unless one is given. */
export function formatDateTime(iso: string, lang: Lang, timeZone?: string): string {
  return new Intl.DateTimeFormat(localeFor(lang), {
    dateStyle: 'medium',
    timeStyle: 'short',
    hour12: hour12(lang),
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso));
}

/** A number written the way the language groups digits. */
export function formatNumber(value: number, lang: Lang): string {
  return new Intl.NumberFormat(localeFor(lang)).format(value);
}

/** An amount of money, e.g. "$3" (D92: the supporter's own plan; nobody else ever sees it). */
export function formatPrice(amount: number, currency: string, lang: Lang): string {
  return new Intl.NumberFormat(localeFor(lang), {
    style: 'currency',
    currency,
    ...(Number.isInteger(amount) && { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  }).format(amount);
}
