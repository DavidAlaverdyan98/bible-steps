import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';

import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { formatIssue, validateContent } from '../src/content/rules';
import { LessonSchema, type Lesson } from '../src/content/schema';
import { catalogChanges, catalogRows, type CatalogRow, type CatalogTarget } from './catalog';
import { jsonPaths, readJsonFiles, ROOT } from './content-files';

// npm run catalog:publish -- --target local|dev|prod
// Publishes the lesson catalog to a Supabase database (D7). `local` uses the local stack's
// standard demo key from `supabase status`; `dev` and `prod` read their URL and secret key from
// .env.server.local only (never EXPO_PUBLIC_*). Rows are added or updated, never deleted (D46).

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

const TargetSchema = z.enum(['local', 'dev', 'prod']);
const targetArg = process.argv[process.argv.indexOf('--target') + 1];
const parsedTarget = TargetSchema.safeParse(process.argv.includes('--target') ? targetArg : '');
if (!parsedTarget.success) fail('Usage: npm run catalog:publish -- --target local|dev|prod');
const target: CatalogTarget = parsedTarget.data;

// 1. The lessons, checked as the app's channel would see them (D27).
const channel = target === 'prod' ? 'production' : 'development';
const content = readJsonFiles(jsonPaths('content/courses'));
const locales = readJsonFiles(jsonPaths('src/i18n/locales'));
const errors = [
  ...content.errors,
  ...validateContent({ files: content.files, locales: locales.files, channel })
    .filter((i) => i.level === 'error')
    .map(formatIssue),
];
if (errors.length > 0)
  fail(`${errors.join('\n')}\nFix the content first (npm run validate:content).`);

const lessons: Lesson[] = content.files
  .filter((f) => !f.path.endsWith('/course.json'))
  .map((f) => LessonSchema.parse(f.data));
const built = catalogRows(lessons, target);
if (!built.ok) fail(`${built.errors.join('\n')}\nThe language versions of a lesson must agree.`);

// 2. Where to publish.
type Connection = { url: string; key: string };

function localConnection(): Connection {
  let status: unknown;
  try {
    status = JSON.parse(
      execSync('npx supabase status -o json', {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }),
    );
  } catch {
    fail('The local Supabase is not running. Start it with: npx supabase start');
  }
  const s = z
    .object({ API_URL: z.string().url(), SECRET_KEY: z.string().min(1) })
    .safeParse(status);
  if (!s.success) fail('Could not read the local Supabase URL and key from `supabase status`.');
  return { url: s.data.API_URL, key: s.data.SECRET_KEY };
}

function cloudConnection(which: 'DEV' | 'PROD'): Connection {
  const file = join(ROOT, '.env.server.local');
  const env: Record<string, string | undefined> = {};
  try {
    // Loads only this file's variables into a private object, not into process.env.
    const before = { ...process.env };
    process.loadEnvFile(file);
    for (const name of [`SUPABASE_${which}_URL`, `SUPABASE_${which}_SECRET_KEY`]) {
      env[name] = process.env[name];
      if (before[name] === undefined) delete process.env[name];
      else process.env[name] = before[name];
    }
  } catch {
    fail(
      `Missing .env.server.local. Create it and set SUPABASE_${which}_URL and SUPABASE_${which}_SECRET_KEY (docs/sharing.md).`,
    );
  }
  const url = env[`SUPABASE_${which}_URL`];
  const key = env[`SUPABASE_${which}_SECRET_KEY`];
  if (!url || !/^https:\/\/\S+$/.test(url)) {
    fail(`SUPABASE_${which}_URL in .env.server.local is missing or not an https:// address.`);
  }
  if (!key) fail(`SUPABASE_${which}_SECRET_KEY in .env.server.local is missing.`);
  if (key.startsWith('sb_publishable_')) {
    fail(`SUPABASE_${which}_SECRET_KEY is a publishable key; the catalog needs the secret key.`);
  }
  return { url, key };
}

const connection =
  target === 'local' ? localConnection() : cloudConnection(target === 'dev' ? 'DEV' : 'PROD');
const db = createClient(connection.url, connection.key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// 3. What changes, a confirmation for the cloud, then the upsert.
async function main() {
  const { data, error } = await db.from('lessons_catalog').select('*');
  if (error) fail(`Could not read lessons_catalog: ${error.message}`);
  const server = (data ?? []) as CatalogRow[];
  if (!built.ok) return;
  const changes = catalogChanges(built.rows, server);

  const out = (line: string) => process.stdout.write(`${line}\n`);
  out(`Catalog → ${target} (${connection.url}), ${channel} lessons`);
  for (const r of changes.added) out(`  + ${r.lesson_id} (${r.status}, ${r.est_minutes} min)`);
  for (const c of changes.changed) out(`  ~ ${c.row.lesson_id}: ${c.fields.join(', ')}`);
  for (const id of changes.serverOnly)
    out(`  ! ${id} is on the server but not in the files (kept)`);
  out(
    `${changes.added.length} new, ${changes.changed.length} changed, ${changes.unchanged} unchanged`,
  );

  const toWrite = [...changes.added, ...changes.changed.map((c) => c.row)];
  if (toWrite.length === 0) return;

  if (target !== 'local') {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`Publish these changes to ${target}? Type "yes": `);
    rl.close();
    if (answer.trim() !== 'yes') fail('Nothing published.');
  }

  const { error: writeError } = await db
    .from('lessons_catalog')
    .upsert(toWrite, { onConflict: 'lesson_id' });
  if (writeError) fail(`Publishing failed: ${writeError.message}`);
  out(`Published ${toWrite.length} rows to ${target}.`);
}

main().catch((e: unknown) =>
  fail(`Publishing failed: ${e instanceof Error ? e.message : String(e)}`),
);
