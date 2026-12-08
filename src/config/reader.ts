import type { ContentLanguage, PassageRef } from '@/content/schema';

/** bible.com version ids (D25, O4): English NIV, Armenian New Etchmiadzin (Eastern). */
export const READER_VERSION_IDS: Record<ContentLanguage, number> = { en: 111, hy: 2860 };

/**
 * The "Read the passage" link (D25). A list such as 1-5,7 opens the span from the first to the
 * last verse (1-7). The reference is only ever used in this link, never shown (R14).
 */
export function readerUrl(ref: PassageRef, lang: ContentLanguage): string {
  const numbers = ref.verses.split(/[,-]/).map(Number);
  const first = Math.min(...numbers);
  const last = Math.max(...numbers);
  const verses = first === last ? String(first) : `${first}-${last}`;
  return `https://www.bible.com/bible/${READER_VERSION_IDS[lang]}/${ref.book}.${ref.chapter}.${verses}`;
}
