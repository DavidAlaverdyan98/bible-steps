import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import offensiveData from '../src/domain/data/offensive.json';
import reservedData from '../src/domain/data/reserved.json';
import { usernameWords } from '../src/domain/username.ts';

// npm run db:username-words — write a migration that gives the database the username word lists,
//   if the newest one differs from src/domain/data/ (D80).
// npm run check:username-words — fail if it differs (part of npm run verify).

const ROOT = join(__dirname, '..');
const MIGRATIONS = 'supabase/migrations';
const SUFFIX = '_username_words.sql';

export type Words = { offensive: readonly string[]; reserved: readonly string[] };

const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** The whole migration: it replaces the table's contents with these words. */
export function wordsMigrationSql(words: Words): string {
  const rows = [
    ...words.offensive.map((w) => `  ('offensive', ${quote(w)})`),
    ...words.reserved.map((w) => `  ('reserved', ${quote(w)})`),
  ];
  return (
    '-- GENERATED – do not edit. Written by `npm run db:username-words` from src/domain/data/ (D80).\n' +
    '-- The username word lists as checkUsername reads them (R37, D19), for admin.rename_username.\n' +
    '-- To change them: edit the JSON files, then run `npm run db:username-words`.\n\n' +
    'delete from admin.username_words;\n' +
    (rows.length > 0
      ? `insert into admin.username_words (kind, word) values\n${rows.join(',\n')};\n`
      : '')
  );
}

/** The newest words migration among these file names, or null. */
export function newestWordsMigration(names: readonly string[]): string | null {
  const found = names.filter((n) => n.endsWith(SUFFIX)).sort();
  return found[found.length - 1] ?? null;
}

/** A migration timestamp after every existing one and not before `now` (YYYYMMDDHHMMSS). */
export function nextTimestamp(names: readonly string[], now: Date): string {
  const fromNow = now.toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const last = names
    .map((n) => n.slice(0, 14))
    .filter((s) => /^\d{14}$/.test(s))
    .sort()
    .pop();
  if (last === undefined || fromNow > last) return fromNow;
  return String(BigInt(last) + 1n);
}

function main() {
  const check = process.argv.includes('--check');
  const dir = join(ROOT, MIGRATIONS);
  const names = readdirSync(dir);
  const expected = wordsMigrationSql(
    usernameWords({ offensive: offensiveData, reserved: reservedData }),
  );
  const newest = newestWordsMigration(names);
  const current = newest
    ? readFileSync(join(dir, newest), 'utf8').replace(/\r\n/g, '\n')
    : null;
  if (current === expected) {
    process.stdout.write('Username words: the database copy matches src/domain/data/.\n');
    return;
  }
  if (check) {
    process.stderr.write(
      'Username words: the database copy differs from src/domain/data/. Run npm run db:username-words.\n',
    );
    process.exit(1);
  }
  const name = `${nextTimestamp(names, new Date())}${SUFFIX}`;
  writeFileSync(join(dir, name), expected);
  process.stdout.write(`Username words: wrote ${MIGRATIONS}/${name}\n`);
}

if (require.main === module) main();
