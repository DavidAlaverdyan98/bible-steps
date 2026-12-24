// Checks and report for the app's UI strings (Task 3.8, D30, D68). Pure: callers read the files.

import { pushMessage, type PushKind } from '../src/domain/push.ts';

export type Strings = Record<string, string>;

const PUSH_KINDS: readonly PushKind[] = ['friend_joined', 'target_reached'];

/** Server-side challenge push texts (src/domain/push.ts), flattened for checks and hy-review. */
export function pushStrings(lang: 'hy' | 'en'): Strings {
  const out: Strings = {};
  for (const kind of PUSH_KINDS) {
    const m = pushMessage(kind, lang);
    out[`push.${kind}.title`] = m.title;
    out[`push.${kind}.body`] = m.body;
  }
  return out;
}

/** Placeholders that always hold a number, so they must be formatted with Intl (D68). */
export const NUMBER_PLACEHOLDERS = [
  'count',
  'position',
  'total',
  'done',
  'minutes',
  'goal',
  'number',
  'age',
  'days',
  'lessons',
  'ms',
  'budget',
  'last',
  'slowest',
  'min',
  'max',
] as const;

/** Armenian strings that rightly have no Armenian letters: names and pure layouts. */
export const SAME_IN_BOTH = [
  'common.languageName.en',
  'lesson.placed',
  'me.courseValue',
  'milestone.certificateBrand',
  'milestone.levelOf',
  'reminders.title',
  'support.storeApple',
  'support.storeGoogle',
] as const;

const PLACEHOLDER = 'TODO-HY';
const ARMENIAN = /[Ա-և]/;
// A stop ends the string (possibly inside quotes) or precedes another sentence.
// Leave separators inside clock times, URLs and label/value pairs alone.
const LATIN_SENTENCE_STOP = /:[»”’"')\]]*(?:\s*$|\s+[«“"'(]?\p{Lu}|[Ա-Ֆ])/u;
const PLURAL = /_(one|other)$/;

/** Every string in a nested JSON object, keyed by its dotted path. */
export function flatten(value: unknown, prefix = ''): Strings {
  if (typeof value === 'string') return { [prefix]: value };
  if (typeof value !== 'object' || value === null) return { [prefix]: String(value) };
  return Object.fromEntries(
    Object.entries(value).flatMap(([k, v]) =>
      Object.entries(flatten(v, prefix ? `${prefix}.${k}` : k)),
    ),
  );
}

/** The `{{name, format}}` placeholders in a string, as written, sorted. */
export function placeholders(text: string): string[] {
  return [...text.matchAll(/{{\s*([^}]+?)\s*}}/g)].map((m) => m[1] ?? '').sort();
}

/** Every problem with the two languages' UI strings; empty when all is well. */
export function checkStrings(en: Strings, hy: Strings): string[] {
  const issues: string[] = [];
  const langs = { en, hy };
  for (const [lang, own] of Object.entries(langs)) {
    const other = lang === 'en' ? hy : en;
    for (const key of Object.keys(other)) {
      if (!(key in own)) issues.push(`${lang}: missing ${key}`);
    }
    for (const [key, text] of Object.entries(own)) {
      if (text.trim() === '') issues.push(`${lang}: ${key} is empty`);
      if (text.includes(PLACEHOLDER)) issues.push(`${lang}: ${key} still says ${PLACEHOLDER}`);
      for (const p of placeholders(text)) {
        const [name, format] = p.split(',').map((s) => s.trim());
        if (NUMBER_PLACEHOLDERS.some((n) => n === name) && format !== 'number') {
          issues.push(`${lang}: ${key} shows {{${name}}} without ", number" (D68)`);
        }
        if (name === 'count' && !PLURAL.test(key)) {
          issues.push(`${lang}: ${key} uses {{count}} but has no _one/_other forms`);
        }
      }
      const plural = PLURAL.exec(key);
      if (plural) {
        const twin = key.replace(PLURAL, plural[1] === 'one' ? '_other' : '_one');
        if (!(twin in own)) issues.push(`${lang}: ${key} has no ${twin}`);
      }
    }
  }
  for (const [key, text] of Object.entries(hy)) {
    if (LATIN_SENTENCE_STOP.test(text)) {
      issues.push(
        `hy: ${key} uses ":" as a sentence end. Use the Armenian full stop "։" (U+0589).`,
      );
    }
    const enText = en[key];
    if (enText !== undefined && placeholders(text).join() !== placeholders(enText).join()) {
      issues.push(`hy: ${key} has different placeholders from en`);
    }
    if (!ARMENIAN.test(text) && !SAME_IN_BOTH.some((k) => k === key) && text.trim() !== '') {
      issues.push(`hy: ${key} has no Armenian letters (still English?)`);
    }
  }
  return issues;
}

/** Screens, in the order of docs/screens.md, for each top-level group of keys. */
export const SCREEN_OF_GROUP: Record<string, string> = {
  onboarding: 'Onboarding (S01–S03)',
  home: 'Home (S04)',
  path: 'Course path (S05)',
  lesson: 'Lesson player (S06–S09)',
  me: 'Me and settings (S10)',
  account: 'Sign up and account (S11, S13)',
  courses: 'Course catalog (S14)',
  practice: 'Practice (S15)',
  milestone: 'Level and course complete (S16)',
  reminders: 'Reminders (S17 and the notification)',
  profile: 'Username and avatar (S18)',
  friends: 'Friends (S19–S22)',
  challenges: 'Weekly challenges (S23–S24)',
  push: 'Server push notifications (src/domain/push.ts)',
  hero: "The hero's lines",
  tabs: 'Tab bar',
  ui: 'Shared parts (on many screens)',
  common: 'Shared words',
  dev: 'Developer panel (not in store builds)',
};

export type ReportRow = { key: string; hy: string; en: string; change: 'new' | 'changed' };

/** The words a reader sees: number formats inside placeholders don't change them. */
const words = (text: string | undefined) =>
  text?.replace(/{{\s*(\w+)\s*,\s*number\s*}}/g, '{{$1}}');

/** Armenian strings whose words are new or different since `before`, in key order. */
export function changedSince(before: Strings, hy: Strings, en: Strings): ReportRow[] {
  return Object.keys(hy)
    .filter((key) => words(before[key]) !== words(hy[key]))
    .sort()
    .map((key) => ({
      key,
      hy: hy[key] ?? '',
      en: en[key] ?? '',
      change: key in before ? 'changed' : 'new',
    }));
}

/** Status cells from an earlier report, by key, kept while the Armenian is unchanged. */
export function earlierStatuses(markdown: string): Map<string, { hy: string; status: string }> {
  const rows = new Map<string, { hy: string; status: string }>();
  for (const line of markdown.split('\n')) {
    const cells = line.split(/(?<!\\)\|/).map((c) => c.trim());
    const key = /^`([^`]+)`$/.exec(cells[1] ?? '')?.[1];
    const status = cells.at(-2);
    if (key && cells.length >= 5 && status !== undefined) {
      rows.set(key, { hy: unescapeCell(cells[2] ?? ''), status });
    }
  }
  return rows;
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const unescapeCell = (s: string) => s.replace(/\\\|/g, '|');

/** The review report: every changed Armenian string, grouped by screen. */
export function reportMarkdown(
  rows: ReportRow[],
  earlier: Map<string, { hy: string; status: string }>,
  baseRef: string,
): string {
  const groups = new Map<string, ReportRow[]>();
  for (const name of Object.keys(SCREEN_OF_GROUP)) groups.set(name, []);
  for (const row of rows) {
    const group = row.key.split('.')[0] ?? '';
    const list = groups.get(group) ?? [];
    list.push(row);
    groups.set(group, list);
  }
  const out = [
    '# Armenian strings to check',
    '',
    `Every Armenian UI string that is new or changed since \`${baseRef}\` (${rows.length} strings),`,
    'grouped by screen. Keys are in `src/i18n/locales/hy.json`. Generated by `npm run strings:report`;',
    'running it again keeps each Status while the Armenian is unchanged. Mark a row `checked`, or',
    'write the better Armenian in the Status cell and ask Claude to apply it.',
    '',
    'Questions carry ՞ on the stressed word and no "?" at the end; statements end with ։.',
    '`{{name}}` is filled in by the app; `, number` means the number is written the Armenian way.',
    '',
  ];
  for (const [group, list] of groups) {
    if (list.length === 0) continue;
    out.push(`## ${SCREEN_OF_GROUP[group] ?? group}`, '');
    out.push('| Key | Armenian | English | New? | Status |', '|---|---|---|---|---|');
    for (const row of list) {
      const before = earlier.get(row.key);
      const status = before && before.hy === row.hy ? before.status : 'to check';
      out.push(
        `| \`${row.key}\` | ${cell(row.hy)} | ${cell(row.en)} | ${row.change} | ${cell(status)} |`,
      );
    }
    out.push('');
  }
  return out.join('\n');
}
