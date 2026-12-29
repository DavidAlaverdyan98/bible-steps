// GENERATED – do not edit. Copied from src/domain/languages.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* D99: the one list of app languages. Every other place (types, Zod schemas, strings checks, the
   language choice, the database check) is built from this list or tested against it, so a fourth
   language starts here. */

export const LANGUAGES = ['hy', 'en', 'ru'] as const;
export type Lang = (typeof LANGUAGES)[number];

export type LanguageInfo = {
  /** The language's English name, for checks and reports. */
  readonly englishName: string;
  /** The language's name in itself, the same in every app language (R1, S01). */
  readonly nativeName: string;
  /** The Intl locale for numbers, dates and times (D68). */
  readonly locale: string;
  /** 12-hour clock (D68). */
  readonly hour12: boolean;
  /** i18next plural categories every `{{count}}` key needs (D68). */
  readonly plurals: readonly ('one' | 'few' | 'many' | 'other')[];
  /** A letter of the language's own script; a translated string without one is still untranslated. */
  readonly letters: RegExp | null;
};

export const LANGUAGE_INFO: Readonly<Record<Lang, LanguageInfo>> = {
  hy: {
    englishName: 'Armenian',
    nativeName: 'Հայերեն',
    locale: 'hy-AM',
    hour12: false,
    plurals: ['one', 'other'],
    letters: /[Ա-և]/,
  },
  en: {
    englishName: 'English',
    nativeName: 'English',
    locale: 'en',
    hour12: true,
    plurals: ['one', 'other'],
    letters: null,
  },
  ru: {
    englishName: 'Russian',
    nativeName: 'Русский',
    locale: 'ru-RU',
    hour12: false,
    plurals: ['one', 'few', 'many', 'other'],
    letters: /[А-яЁё]/,
  },
};

/** The language English stands in for when nothing better is known (a phone in another language). */
export const DEFAULT_LANG: Lang = 'en';

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/** Any language tag (`ru`, `ru-RU`, `hy`) to an app language; unknown → English. */
export function toLang(value: string | null | undefined): Lang {
  const base = value?.toLowerCase().split(/[-_]/)[0];
  return isLang(base) ? base : DEFAULT_LANG;
}
