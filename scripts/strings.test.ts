import en from '../src/i18n/locales/en.json';
import { LANGUAGES } from '../src/domain/languages.ts';
import hy from '../src/i18n/locales/hy.json';
import ru from '../src/i18n/locales/ru.json';
import {
  changedSince,
  checkStrings,
  earlierStatuses,
  flatten,
  pushStrings,
  reportMarkdown,
  SCREEN_OF_GROUP,
} from './strings';

describe('UI string checks (Task 3.8, D99)', () => {
  it('AGENTS #8, D30, D68, D99: the real hy, en and ru strings (including push texts) have no issues', () => {
    expect(
      checkStrings({
        en: { ...flatten(en), ...pushStrings('en') },
        hy: { ...flatten(hy), ...pushStrings('hy') },
        ru: { ...flatten(ru), ...pushStrings('ru') },
      }),
    ).toEqual([]);
  });

  it('D99: every language in the one list has a strings file that is checked', () => {
    const files: Record<string, unknown> = { en, hy, ru };
    expect(Object.keys(files).sort()).toEqual([...LANGUAGES].sort());
  });

  it('AGENTS #8: a key missing in any language is listed', () => {
    const issues = checkStrings({ en: { a: 'A', b: 'B' }, hy: { a: 'Ա', c: 'Գ' }, ru: { a: 'А' } });
    expect(issues).toContain('hy: missing b');
    expect(issues).toContain('en: missing c');
    expect(issues).toContain('ru: missing b');
  });

  it('D30: TODO-HY, TODO-RU and empty strings are listed', () => {
    const issues = checkStrings({
      en: { a: 'A', b: 'B' },
      hy: { a: 'TODO-HY Ա', b: ' ' },
      ru: { a: 'TODO-RU А', b: 'Б' },
    });
    expect(issues).toContain('hy: a still says TODO-HY');
    expect(issues).toContain('hy: b is empty');
    expect(issues).toContain('ru: a still says TODO-RU');
  });

  it('AGENTS #8: English left in a translation is listed, unless it is a name or layout', () => {
    expect(checkStrings({ en: { a: 'Hello' }, hy: { a: 'Hello' } })).toContain(
      'hy: a has no Armenian letters (still English?)',
    );
    expect(checkStrings({ en: { a: 'Hello' }, ru: { a: 'Hello' } })).toContain(
      'ru: a has no Russian letters (still English?)',
    );
    expect(
      checkStrings({
        en: { 'reminders.title': 'Bible Steps' },
        hy: { 'reminders.title': 'Bible Steps' },
        ru: { 'reminders.title': 'Bible Steps' },
      }),
    ).toEqual([]);
  });

  it('AGENTS #8: placeholders must match English', () => {
    expect(checkStrings({ en: { a: 'Hi {{name}}' }, hy: { a: 'Բարև {{course}}' } })).toContain(
      'hy: a has different placeholders from en',
    );
    expect(checkStrings({ en: { a: 'Hi {{name}}' }, ru: { a: 'Привет {{course}}' } })).toContain(
      'ru: a has different placeholders from en',
    );
  });

  it('D68: {{count}} is only used with plural forms, in every language', () => {
    const issues = checkStrings({
      en: { a: '{{count, number}} days', b_one: '{{count, number}} day' },
      hy: { a: '{{count, number}} օր', b_one: '{{count, number}} օր', b_other: '{{count, number}} օր' },
    });
    expect(issues).toContain('en: a uses {{count}} but has no plural forms');
    expect(issues).toContain('hy: a uses {{count}} but has no plural forms');
    expect(issues).toContain('en: b_one uses {{count}} but has no plural forms');
  });

  it('D99: Russian needs _one, _few, _many and _other for every plural key', () => {
    const en = { 'x.lessons_one': '{{count, number}} lesson', 'x.lessons_other': '{{count, number}} lessons' };
    expect(
      checkStrings({
        en,
        ru: { 'x.lessons_one': '{{count, number}} урок', 'x.lessons_other': '{{count, number}} урока' },
      }),
    ).toEqual(['ru: missing x.lessons_few', 'ru: missing x.lessons_many']);
    expect(
      checkStrings({
        en,
        ru: {
          'x.lessons_one': '{{count, number}} урок',
          'x.lessons_few': '{{count, number}} урока',
          'x.lessons_many': '{{count, number}} уроков',
          'x.lessons_other': '{{count, number}} урока',
        },
      }),
    ).toEqual([]);
    expect(
      checkStrings({
        en,
        hy: { 'x.lessons_one': '{{count, number}} դաս', 'x.lessons_few': '{{count, number}} դաս', 'x.lessons_other': '{{count, number}} դաս' },
      }),
    ).toEqual(['hy: x.lessons_few is not a plural form of Armenian (one, other)']);
  });

  it('D99: a key that only looks plural (too_many) is an ordinary key', () => {
    expect(
      checkStrings({ en: { 'e.too_many': 'Too many' }, ru: { 'e.too_many': 'Слишком много' } }),
    ).toEqual([]);
  });

  it.each([
    ['Ваше пожертвование', 'says "пожертвование"'],
    ['Попробуйте еще раз.', 'leaves out "ё"'],
    ['Спасибо за ее помощь.', 'leaves out "ё"'],
    ['Спасибо, что Вы с нами.', 'writes "Вы" with a capital'],
  ])('D92, D99: Russian style rules catch %s', (text, problem) => {
    const issues = checkStrings({ en: { a: 'A' }, ru: { a: text } });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain(`ru: a ${problem}`);
  });

  it('D99: polite «вы» with a small letter, «Вы» at a sentence start and «поддержать» pass', () => {
    expect(
      checkStrings({
        en: { a: 'A', b: 'B', c: 'C' },
        ru: { a: 'Вы уже друзья. Спасибо, что вы с нами.', b: 'Поддержать Bible Steps', c: 'Ещё раз?' },
      }),
    ).toEqual([]);
  });

  it.each([
    'Վառվում է:',
    'Վառվում է: Կհանդիպենք վաղը։',
    '«Վառվում է:»',
    'Դաս {{number, number}}:  ',
  ])('D68: detects a Latin colon ending an Armenian sentence in %s', (text) => {
    const issues = checkStrings({ en: { card: text }, hy: { card: text } });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain('hy: card uses ":"');
  });

  it('D68: keeps Armenian full stops, time separators, URLs and English colons', () => {
    expect(
      checkStrings({
        en: { card: 'Next: 7:00 PM.', link: 'Open https://example.com', name: 'Name: {{name}}' },
        hy: {
          card: 'Վառվում է։ Կհանդիպենք 19:00-ին։',
          link: 'Բացել https://example.com',
          name: 'Անուն: {{name}}',
        },
      }),
    ).toEqual([]);
  });

  it('D68: a number placeholder without ", number" is listed', () => {
    expect(checkStrings({ en: { a: '{{minutes}} min' }, hy: { a: '{{minutes}} րոպե' } })).toContain(
      'en: a shows {{minutes}} without ", number" (D68)',
    );
    expect(
      checkStrings({ en: { a: '{{minutes, number}} min' }, hy: { a: '{{minutes, number}} րոպե' } }),
    ).toEqual([]);
  });
});

describe('Armenian review report (Task 3.8)', () => {
  const before = { 'home.title': 'Տուն', 'home.old': 'Հին' };
  const nowHy = { 'home.title': 'Տուն', 'home.old': 'Նոր', 'me.goal': 'Նպատակ' };
  const nowEn = { 'home.title': 'Home', 'home.old': 'New', 'me.goal': 'Goal' };

  it('lists only Armenian strings that are new or changed since the base', () => {
    expect(changedSince(before, nowHy, nowEn)).toEqual([
      { key: 'home.old', hy: 'Նոր', en: 'New', change: 'changed' },
      { key: 'me.goal', hy: 'Նպատակ', en: 'Goal', change: 'new' },
    ]);
  });

  it('D68: adding ", number" to a placeholder is not a change to review', () => {
    expect(
      changedSince({ 'ui.x': '{{count}} օր' }, { 'ui.x': '{{count, number}} օր' }, { 'ui.x': '' }),
    ).toEqual([]);
  });

  it('groups rows by screen and keeps a status while the Armenian is unchanged', () => {
    const rows = changedSince(before, nowHy, nowEn);
    const first = reportMarkdown(rows, new Map(), 'step-1-done');
    expect(first).toContain(`## ${SCREEN_OF_GROUP.home}`);
    expect(first).toContain(`## ${SCREEN_OF_GROUP.me}`);
    expect(first.indexOf(SCREEN_OF_GROUP.home ?? '')).toBeLessThan(
      first.indexOf(SCREEN_OF_GROUP.me ?? ''),
    );
    expect(first).toContain('| `me.goal` | Նպատակ | Goal | new | to check |');

    const marked = first.replace('| new | to check |', '| new | checked |');
    const again = reportMarkdown(rows, earlierStatuses(marked), 'step-1-done');
    expect(again).toContain('| `me.goal` | Նպատակ | Goal | new | checked |');

    const edited = reportMarkdown(
      changedSince(before, { ...nowHy, 'me.goal': 'Նպատակը' }, nowEn),
      earlierStatuses(marked),
      'step-1-done',
    );
    expect(edited).toContain('| `me.goal` | Նպատակը | Goal | new | to check |');
  });

  it('keeps a "|" inside a string from breaking the table', () => {
    const text = reportMarkdown(
      [{ key: 'ui.x', hy: 'Ա | Բ', en: 'A | B', change: 'new' }],
      new Map(),
      'base',
    );
    expect(text).toContain('| `ui.x` | Ա \\| Բ | A \\| B | new | to check |');
    expect(earlierStatuses(text).get('ui.x')).toEqual({ hy: 'Ա | Բ', status: 'to check' });
  });

  it('keeps a "|" in a Status note the same however often the report is rebuilt', () => {
    const rows = [{ key: 'ui.x', hy: 'Ա', en: 'A', change: 'new' as const }];
    let text = reportMarkdown(rows, new Map(), 'base').replace(
      '| new | to check |',
      '| new | Better: Ա \\| Բ |',
    );
    expect(earlierStatuses(text).get('ui.x')).toEqual({ hy: 'Ա', status: 'Better: Ա | Բ' });
    for (let i = 0; i < 3; i += 1) text = reportMarkdown(rows, earlierStatuses(text), 'base');
    expect(text).toContain('| `ui.x` | Ա | A | new | Better: Ա \\| Բ |');
  });

  it('includes server push notification texts in its own review section', () => {
    const rows = changedSince({}, pushStrings('hy'), pushStrings('en'));
    expect(rows.map((r) => r.key)).toEqual([
      'push.friend_joined.body',
      'push.friend_joined.title',
      'push.target_reached.body',
      'push.target_reached.title',
    ]);
    const text = reportMarkdown(rows, new Map(), 'step-1-done');
    expect(text).toContain(`## ${SCREEN_OF_GROUP.push}`);
    expect(text).toContain('`push.friend_joined.title`');
  });
});
