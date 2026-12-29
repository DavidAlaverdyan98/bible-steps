import en from './locales/en.json';
import hy from './locales/hy.json';
import ru from './locales/ru.json';
import { LANGUAGES } from '@/domain/languages.ts';

import { initI18n, pickInitialLanguage, resources, setUiLanguage } from './index';

function keys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe('languages', () => {
  it('AGENTS #8: hy and en have exactly the same keys', () => {
    expect(keys(hy).sort()).toEqual(keys(en).sort());
  });

  it('AGENTS #8, D99: ru has every English key, with Russian plural forms', () => {
    const base = (k: string) => k.replace(/_(one|few|many|other)$/, '');
    expect([...new Set(keys(ru).map(base))].sort()).toEqual([...new Set(keys(en).map(base))].sort());
  });

  it('D99: every app language has its resources', () => {
    expect(Object.keys(resources).sort()).toEqual([...LANGUAGES].sort());
  });

  it('AGENTS #8: no Armenian string is left empty', () => {
    const strings = keys(hy).map((key) =>
      key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], hy),
    );
    for (const s of strings) expect(typeof s === 'string' && s.trim().length > 0).toBe(true);
  });

  it('R1: starts in Armenian when the phone is set to Armenian', () => {
    expect(pickInitialLanguage([{ languageCode: 'hy' }, { languageCode: 'en' }])).toBe('hy');
  });

  it.each([
    [[{ languageCode: 'ru' }], 'ru'],
    [[{ languageCode: 'RU' }, { languageCode: 'en' }], 'ru'],
    [[{ languageCode: 'de' }, { languageCode: 'ru' }], 'ru'],
    [[{ languageCode: 'de' }, { languageCode: 'hy' }], 'hy'],
  ])('R1, D99: suggests the first of the phone\'s languages the app speaks (%j)', (locales, lang) => {
    expect(pickInitialLanguage(locales)).toBe(lang);
  });

  it.each([
    [[{ languageCode: 'de' }]],
    [[{ languageCode: 'en' }]],
    [[{ languageCode: null }]],
    [[]],
  ])('R1: starts in English otherwise (%j)', (locales) => {
    expect(pickInitialLanguage(locales)).toBe('en');
  });

  it('switches language at once and uses one/other plurals in both', () => {
    const i18n = initI18n('en');
    expect(i18n.t('ui.streak', { count: 1 })).toBe('Streak: 1 day');
    expect(i18n.t('ui.streak', { count: 5 })).toBe('Streak: 5 days');
    setUiLanguage('hy');
    expect(i18n.language).toBe('hy');
    expect(i18n.t('ui.streak', { count: 5 })).toBe('Անընդմեջ օրեր՝ 5');
    expect(i18n.t('common.check')).toBe('Ստուգել');
    setUiLanguage('en');
  });

  it.each([
    [1, '1 урок'],
    [2, '2 урока'],
    [4, '4 урока'],
    [5, '5 уроков'],
    [11, '11 уроков'],
    [21, '21 урок'],
    [22, '22 урока'],
    [25, '25 уроков'],
    [1000, '1 000 уроков'],
  ])('D68, D99: Russian plural of %i is "%s"', (count, text) => {
    const i18n = initI18n('en');
    setUiLanguage('ru');
    expect(i18n.t('onboarding.lessonCount', { count }).replace(/\s/g, ' ')).toBe(text);
    setUiLanguage('en');
  });

  it('D99: switching to Russian changes every text at once', () => {
    const i18n = initI18n('en');
    setUiLanguage('ru');
    expect(i18n.language).toBe('ru');
    expect(i18n.t('common.check')).toBe('Проверить');
    expect(i18n.t('ui.streak', { count: 3 })).toBe('3 дня подряд');
    expect(i18n.t('support.card.action')).toBe('Поддержать');
    setUiLanguage('en');
  });
});
