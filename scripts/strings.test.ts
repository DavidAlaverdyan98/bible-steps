import en from '../src/i18n/locales/en.json';
import hy from '../src/i18n/locales/hy.json';
import {
  changedSince,
  checkStrings,
  earlierStatuses,
  flatten,
  pushStrings,
  reportMarkdown,
  SCREEN_OF_GROUP,
} from './strings';

describe('UI string checks (Task 3.8)', () => {
  it('AGENTS #8, D30, D68: the real hy and en strings (including push texts) have no issues', () => {
    expect(
      checkStrings(
        { ...flatten(en), ...pushStrings('en') },
        { ...flatten(hy), ...pushStrings('hy') },
      ),
    ).toEqual([]);
  });

  it('AGENTS #8: a key missing in either language is listed', () => {
    const issues = checkStrings({ a: 'A', b: 'B' }, { a: 'Ա', c: 'Գ' });
    expect(issues).toContain('hy: missing b');
    expect(issues).toContain('en: missing c');
  });

  it('D30: TODO-HY and empty strings are listed', () => {
    const issues = checkStrings({ a: 'A', b: 'B' }, { a: 'TODO-HY Ա', b: ' ' });
    expect(issues).toContain('hy: a still says TODO-HY');
    expect(issues).toContain('hy: b is empty');
  });

  it('AGENTS #8: English left in the Armenian file is listed, unless it is a name or layout', () => {
    expect(checkStrings({ a: 'Hello' }, { a: 'Hello' })).toContain(
      'hy: a has no Armenian letters (still English?)',
    );
    expect(
      checkStrings({ 'reminders.title': 'Bible Steps' }, { 'reminders.title': 'Bible Steps' }),
    ).toEqual([]);
  });

  it('AGENTS #8: placeholders must match between the languages', () => {
    expect(checkStrings({ a: 'Hi {{name}}' }, { a: 'Բարև {{course}}' })).toContain(
      'hy: a has different placeholders from en',
    );
  });

  it('D68: {{count}} is only used with one/other plural forms, in both languages', () => {
    const issues = checkStrings(
      { a: '{{count, number}} days', b_one: '{{count, number}} day' },
      { a: '{{count, number}} օր', b_one: '{{count, number}} օր', b_other: '{{count, number}} օր' },
    );
    expect(issues).toContain('en: a uses {{count}} but has no _one/_other forms');
    expect(issues).toContain('hy: a uses {{count}} but has no _one/_other forms');
    expect(issues).toContain('en: b_one has no b_other');
  });

  it.each([
    'Վառվում է:',
    'Վառվում է: Կհանդիպենք վաղը։',
    '«Վառվում է:»',
    'Դաս {{number, number}}:  ',
  ])('D68: detects a Latin colon ending an Armenian sentence in %s', (text) => {
    const issues = checkStrings({ card: text }, { card: text });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain('hy: card uses ":"');
  });

  it('D68: keeps Armenian full stops, time separators, URLs and English colons', () => {
    expect(
      checkStrings(
        { card: 'Next: 7:00 PM.', link: 'Open https://example.com', name: 'Name: {{name}}' },
        {
          card: 'Վառվում է։ Կհանդիպենք 19:00-ին։',
          link: 'Բացել https://example.com',
          name: 'Անուն: {{name}}',
        },
      ),
    ).toEqual([]);
  });

  it('D68: a number placeholder without ", number" is listed', () => {
    expect(checkStrings({ a: '{{minutes}} min' }, { a: '{{minutes}} րոպե' })).toContain(
      'en: a shows {{minutes}} without ", number" (D68)',
    );
    expect(
      checkStrings({ a: '{{minutes, number}} min' }, { a: '{{minutes, number}} րոպե' }),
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
