import type { LocalDate } from '@/domain/time.ts';
import type { Lang } from '@/domain/types.ts';

/** D68: the Intl locale for each app language. */
export function localeFor(lang: Lang): string {
  return lang === 'hy' ? 'hy-AM' : 'en';
}

/** D68: 12-hour clock in English, 24-hour in Armenian. */
const HOUR12: Record<Lang, boolean> = { en: true, hy: false };

/** A calendar date written out for people, e.g. "January 11, 2027" (S16). */
export function formatLongDate(date: LocalDate, lang: Lang): string {
  const [y, m, d] = date.split('-').map(Number);
  const utc = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  return new Intl.DateTimeFormat(localeFor(lang), { dateStyle: 'long', timeZone: 'UTC' }).format(
    utc,
  );
}

/** A month and year, e.g. "December 2026" (Me, "Learning since", D86). */
export function formatMonthYear(date: LocalDate, lang: Lang): string {
  const [y, m] = date.split('-').map(Number);
  const utc = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, 1));
  return new Intl.DateTimeFormat(localeFor(lang), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utc);
}

/** A time of day given as HH:MM, e.g. "7:00 PM" or "19:00" (reminders). */
export function formatTime(time: string, lang: Lang): string {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m) return time;
  const at = new Date(Date.UTC(2000, 0, 1, Number(m[1]), Number(m[2])));
  return new Intl.DateTimeFormat(localeFor(lang), {
    hour: 'numeric',
    minute: '2-digit',
    hour12: HOUR12[lang],
    timeZone: 'UTC',
  })
    .format(at)
    .replace(/^(\d):/, lang === 'hy' ? '0$1:' : '$1:');
}

/** A moment (ISO string) with its date and time, in the phone's time zone unless one is given. */
export function formatDateTime(iso: string, lang: Lang, timeZone?: string): string {
  return new Intl.DateTimeFormat(localeFor(lang), {
    dateStyle: 'medium',
    timeStyle: 'short',
    hour12: HOUR12[lang],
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
