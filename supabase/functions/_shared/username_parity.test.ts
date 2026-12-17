import { assertEquals } from 'jsr:@std/assert@1.0.19';

import offensiveData from './domain/data/offensive.json' with { type: 'json' };
import reservedData from './domain/data/reserved.json' with { type: 'json' };
import { checkUsername, usernameWords, type UsernameLists } from './domain/username.ts';
import { sql } from './test_support.ts';

/* D80: admin.rename_username runs in SQL, so the database has its own copy of checkUsername
   (admin.username_problem). This test gives both the same names and requires the same answer,
   so the two can't drift apart. */

const opts = { sanitizeOps: false, sanitizeResources: false };
const LISTS: UsernameLists = { offensive: offensiveData, reserved: reservedData };

const LEET: Record<string, string> = { o: '0', i: '1', l: '1', e: '3', a: '4', s: '5', t: '7' };

/** Every listed word, and the ways people dress a word up. */
function variants(word: string): string[] {
  const cap = word.charAt(0).toUpperCase() + word.slice(1);
  const leet = [...word].map((c) => LEET[c] ?? c).join('');
  const mid = Math.floor(word.length / 2);
  return [
    word,
    cap,
    word.toUpperCase(),
    leet,
    `${word}_1`,
    `12${word}`,
    `${word}2026`,
    `x${word}y`,
    `the.${word}`,
    `${word.slice(0, mid)}.${word.slice(mid)}`,
    `${word.slice(0, mid)}_${word.slice(mid)}`,
    word.replace(/(.)/, '$1$1$1'),
    [...word]
      .map((c) => c + c)
      .join('')
      .slice(0, 20),
    `${word.slice(0, mid)}${word.charAt(mid).repeat(4)}${word.slice(mid + 1)}`,
    [...leet]
      .map((c) => c + c)
      .join('')
      .slice(0, 20),
    `${word}${word}`.slice(0, 20),
  ];
}

/** A small seeded generator, so a failure can be repeated. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function randomNames(count: number): string[] {
  const next = random(4_7);
  const common = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.';
  const odd = ['-', ' ', 'é', 'ա', 'ж', '😀', '..', '1', '0'];
  const names: string[] = [];
  for (let i = 0; i < count; i++) {
    const length = Math.floor(next() * 23);
    let name = '';
    for (let j = 0; j < length; j++) {
      name +=
        next() < 0.05
          ? (odd[Math.floor(next() * odd.length)] ?? '')
          : (common[Math.floor(next() * common.length)] ?? '');
    }
    names.push(name);
  }
  return names;
}

const FIXED = [
  '',
  'ab',
  'abc',
  'a'.repeat(20),
  'a'.repeat(21),
  '😀a',
  '😀ab',
  '.abc',
  'abc.',
  'a..b',
  '___',
  '1234',
  'mary.ann',
  'armen_2026',
  'David_2026',
  'classic',
  'passage',
  'assistant',
  'Supp0rt_1',
];

function corpus(): string[] {
  const words = usernameWords(LISTS);
  const names = new Set<string>(FIXED);
  for (const w of [...words.offensive, ...words.reserved]) {
    for (const v of variants(w)) names.add(v);
  }
  for (const n of randomNames(3000)) names.add(n);
  return [...names];
}

Deno.test(
  { name: 'D80: the database refuses exactly the usernames the app refuses', ...opts },
  async () => {
    const names = corpus();
    const rows = await sql<{ name: string; problem: string | null }[]>`
    select n as name, admin.username_problem(n) as problem
      from jsonb_array_elements_text(${sql.json(names)}) as n`;
    assertEquals(rows.length, names.length);
    const fromSql = new Map(rows.map((r) => [r.name, r.problem]));
    const differ: string[] = [];
    const seen = new Map<string, number>();
    for (const name of names) {
      const checked = checkUsername(name, LISTS);
      const expected = checked.ok ? 'allowed' : checked.error;
      seen.set(expected, (seen.get(expected) ?? 0) + 1);
      const actual = fromSql.get(name) ?? 'allowed';
      if (actual !== expected)
        differ.push(`${JSON.stringify(name)}: app ${expected}, sql ${actual}`);
    }
    assertEquals(differ.slice(0, 20), [], `${differ.length} of ${names.length} names differ`);
    // The names must reach every answer, or agreeing would prove little.
    for (const answer of ['allowed', 'length', 'characters', 'dots', 'offensive', 'reserved']) {
      const count = seen.get(answer) ?? 0;
      assertEquals(count >= 20, true, `only ${count} names gave "${answer}"`);
    }
  },
);

Deno.test(
  { name: 'D80: the database holds the same word lists as src/domain/data', ...opts },
  async () => {
    const rows = await sql<{ kind: string; word: string }[]>`
    select kind, word from admin.username_words order by kind, word collate "C"`;
    const words = usernameWords(LISTS);
    const sorted = (list: string[]) => [...list].sort();
    assertEquals(
      sorted(rows.filter((r) => r.kind === 'offensive').map((r) => r.word)),
      sorted(words.offensive),
    );
    assertEquals(
      sorted(rows.filter((r) => r.kind === 'reserved').map((r) => r.word)),
      sorted(words.reserved),
    );
  },
);
