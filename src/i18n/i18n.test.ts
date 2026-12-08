import en from './locales/en.json';
import hy from './locales/hy.json';
import { initI18n, pickInitialLanguage, setUiLanguage } from './index';

function keys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe('languages', () => {
  it('AGENTS #8: hy and en have exactly the same keys', () => {
    expect(keys(hy).sort()).toEqual(keys(en).sort());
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
    [[{ languageCode: 'ru' }]],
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
});
