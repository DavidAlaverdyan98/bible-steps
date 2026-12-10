import type { LocalDate } from '@/domain/time.ts';
import type { Lang } from '@/domain/types.ts';

/** A calendar date written out for people, e.g. "11 January 2027" (S16). */
export function formatLongDate(date: LocalDate, lang: Lang): string {
  const [y, m, d] = date.split('-').map(Number);
  const utc = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  return new Intl.DateTimeFormat(lang === 'hy' ? 'hy-AM' : 'en', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(utc);
}
