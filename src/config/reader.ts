import type { ContentLanguage, PassageRef } from '@/content/schema';

import { SYNODAL_RULES } from './synodalRules';

/**
 * bible.com version ids (D25, O4, D99): English NIV, Armenian New Etchmiadzin (Eastern), Russian
 * Synodal (SYNO).
 */
export const READER_VERSION_IDS: Record<ContentLanguage, number> = { en: 111, hy: 2860, ru: 400 };

/**
 * D99: how each reader version numbers chapters and verses. Lessons keep one passageRef in English
 * numbering in every language; the link converts it for a version that numbers differently.
 */
const NUMBERING: Record<ContentLanguage, 'english' | 'synodal'> = {
  en: 'english',
  hy: 'english',
  ru: 'synodal',
};

type Span = { book: PassageRef['book']; chapter: number; first: number; last: number };


/** D99: one verse in Synodal numbering (Psalms mostly one lower, some books shifted). */
export function synodalVerse(
  book: string,
  chapter: number,
  verse: number,
): { chapter: number; verse: number } {
  const rule = SYNODAL_RULES.find(
    ([b, c, from, to]) => b === book && c === chapter && verse >= from && verse <= to,
  );
  return rule ? { chapter: rule[4], verse: rule[5] + (verse - rule[2]) } : { chapter, verse };
}

/**
 * D99: a passage in Synodal numbering. When the Synodal Bible splits it across two chapters (the
 * English Jonah 1 ends in Synodal 2:1), the link opens the chapter holding most of it.
 */
function toSynodal({ book, chapter, first, last }: Span): Span {
  const byChapter = new Map<number, number[]>();
  for (let verse = first; verse <= last; verse++) {
    const s = synodalVerse(book, chapter, verse);
    byChapter.set(s.chapter, [...(byChapter.get(s.chapter) ?? []), s.verse]);
  }
  const [best, verses] = [...byChapter].reduce((a, b) => (b[1].length > a[1].length ? b : a));
  return { book, chapter: best, first: Math.min(...verses), last: Math.max(...verses) };
}

/**
 * The "Read the passage" link (D25). A list such as 1-5,7 opens the span from the first to the
 * last verse (1-7). The reference is only ever used in this link, never shown (R14).
 */
export function readerUrl(ref: PassageRef, lang: ContentLanguage): string {
  const numbers = ref.verses.split(/[,-]/).map(Number);
  const english: Span = {
    book: ref.book,
    chapter: ref.chapter,
    first: Math.min(...numbers),
    last: Math.max(...numbers),
  };
  const span = NUMBERING[lang] === 'synodal' ? toSynodal(english) : english;
  const verses = span.first === span.last ? String(span.first) : `${span.first}-${span.last}`;
  return `https://www.bible.com/bible/${READER_VERSION_IDS[lang]}/${span.book}.${span.chapter}.${verses}`;
}
