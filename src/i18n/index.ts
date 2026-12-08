import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import hy from './locales/hy.json';

export const UI_LANGUAGES = ['hy', 'en'] as const;
export type UiLanguage = (typeof UI_LANGUAGES)[number];

export const resources = { en: { translation: en }, hy: { translation: hy } } as const;

/** Before the user chooses (R1): Armenian if the phone's language is Armenian, else English. */
export function pickInitialLanguage(locales: { languageCode: string | null }[]): UiLanguage {
  return locales[0]?.languageCode === 'hy' ? 'hy' : 'en';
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
