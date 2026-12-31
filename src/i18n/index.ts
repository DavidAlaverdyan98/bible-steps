import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { DEFAULT_LANG, isLang, LANGUAGES, type Lang } from '@/domain/languages.ts';

import en from './locales/en.json';
import hy from './locales/hy.json';
import ru from './locales/ru.json';

/** D99: the app languages come from the one list in src/domain/languages.ts. */
export const UI_LANGUAGES = LANGUAGES;
export type UiLanguage = Lang;

/** One strings file per language: a language without its file is a type error. */
const LOCALES: Record<Lang, typeof en> = { hy, en, ru };

export const resources = Object.fromEntries(
  LANGUAGES.map((lang) => [lang, { translation: LOCALES[lang] }]),
) as Record<Lang, { translation: typeof en }>;

/**
 * Before the user chooses (R1, D99): the first of the phone's languages that the app speaks, so a
 * phone in Armenian or Russian suggests that language; otherwise English.
 */
export function pickInitialLanguage(locales: { languageCode: string | null }[]): UiLanguage {
  const code = locales.map((l) => l.languageCode?.toLowerCase()).find(isLang);
  return code ?? DEFAULT_LANG;
}

/** The app's one i18next instance. */
const i18n = createInstance();
let started = false;

/** Starts i18next once, synchronously, so the first frame is already translated. */
export function initI18n(language: UiLanguage = pickInitialLanguage(getLocales())) {
  if (!started) {
    started = true;
    void i18n.use(initReactI18next).init({
      resources,
      lng: language,
      fallbackLng: 'en',
      supportedLngs: [...UI_LANGUAGES],
      initAsync: false,
      interpolation: { escapeValue: false }, // React already escapes
    });
  }
  return i18n;
}

/** Switches the language; every screen using `useTranslation` re-renders at once. */
export function setUiLanguage(language: UiLanguage) {
  void i18n.changeLanguage(language);
}

export { i18n };
