import { DEFAULT_LANG, isLang, LANGUAGE_INFO, LANGUAGES, toLang } from './languages.ts';

describe('the one list of app languages (D99)', () => {
  it('D99: Armenian, English and Russian, in that order (the language choice shows this order)', () => {
    expect(LANGUAGES).toEqual(['hy', 'en', 'ru']);
  });

  it('D99: every language has its native name, locale, clock, plural forms and letters', () => {
    expect(Object.keys(LANGUAGE_INFO).sort()).toEqual([...LANGUAGES].sort());
    expect(LANGUAGES.map((l) => LANGUAGE_INFO[l].nativeName)).toEqual([
      'Հայերեն',
      'English',
      'Русский',
    ]);
    expect(LANGUAGE_INFO.ru.plurals).toEqual(['one', 'few', 'many', 'other']);
    for (const lang of LANGUAGES) {
      const { plurals, letters, nativeName } = LANGUAGE_INFO[lang];
      expect(plurals).toContain('other');
      // A language's own name is written in its own letters.
      if (letters) expect(nativeName).toMatch(letters);
    }
  });

  it('D99: a phone or saved language tag maps to an app language; unknown → English', () => {
    expect(toLang('ru')).toBe('ru');
    expect(toLang('ru-RU')).toBe('ru');
    expect(toLang('hy_AM')).toBe('hy');
    expect(toLang('EN')).toBe('en');
    expect(toLang('de')).toBe(DEFAULT_LANG);
    expect(toLang(null)).toBe('en');
    expect(isLang('ru')).toBe(true);
    expect(isLang('ru-RU')).toBe(false);
    expect(isLang(3)).toBe(false);
  });
});
