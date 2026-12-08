import 'i18next';

import type en from './locales/en.json';

// Typed keys: a misspelt translation key is a compile error.
declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof en };
  }
}
