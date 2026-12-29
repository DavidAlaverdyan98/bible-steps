import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';

import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { filesForChannel } from '../src/content/devOnly';
import { checkPeople, lessonLanguages, PeopleFileSchema, PEOPLE_PATH } from '../src/content/people';
import { formatIssue, validateContent } from '../src/content/rules';
import { LessonSchema, type Lesson } from '../src/content/schema';
import { catalogChanges, catalogRows, type CatalogTarget, type ServerRow } from './catalog';
import { connectionFor } from './connection';
import { jsonPaths, parseJsonText, readJsonFiles, ROOT } from './content-files';
import { peopleChanges, peopleRows, type PeopleRow } from './peopleCatalog';

// npm run catalog:publish -- --target local|dev|prod
// Publishes the lesson catalog to a Supabase database (D7); where and with which key: see
// scripts/connection.ts. Rows are added or updated, never deleted (D46). Then People of the Bible
// (D96): each person's published lessons in story order, replacing what the server had.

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
// D69: the test course goes to local and dev (so a signed-in phone can add it), never to prod.
const read = readJsonFiles(jsonPaths('content/courses'));
const content = { ...read, files: filesForChannel(read.files, channel) };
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

// D96: the people, checked against every lesson file, then kept to the lessons published here.
const peopleData = parseJsonText(readFileSync(join(ROOT, PEOPLE_PATH), 'utf8'));
const peopleErrors = checkPeople(peopleData, lessonLanguages(read.files));
if (peopleErrors.length > 0) fail(`${peopleErrors.join('\n')}\nFix ${PEOPLE_PATH} first.`);
const people = peopleRows(
  PeopleFileSchema.parse(peopleData).people,
  new Set(built.rows.map((r) => r.lesson_id)),
);

// 2. Where to publish.
const connection = connectionFor(target, 'the catalog');
const db = createClient(connection.url, connection.key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// 3. What changes, a confirmation for the cloud, then the upsert.
async function main() {
  const { data, error } = await db.from('lessons_catalog').select('*');
  if (error) fail(`Could not read lessons_catalog: ${error.message}`);
  const server = (data ?? []) as ServerRow[];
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

  const { data: serverPeople, error: peopleError } = await db.from('people_lessons').select('*');
  if (peopleError) fail(`Could not read people_lessons: ${peopleError.message}`);
  const personChanges = peopleChanges(people, (serverPeople ?? []) as PeopleRow[]);
  out(
    `People: ${new Set(people.map((r) => r.person_id)).size} people, ${personChanges.upsert.length} places new or changed, ${personChanges.remove.length} removed, ${personChanges.unchanged} unchanged`,
  );

  const toWrite = [...changes.added, ...changes.changed.map((c) => c.row)];
  if (
    toWrite.length === 0 &&
    personChanges.upsert.length === 0 &&
    personChanges.remove.length === 0
  )
    return;

  if (target !== 'local') {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`Publish these changes to ${target}? Type "yes": `);
    rl.close();
    if (answer.trim() !== 'yes') fail('Nothing published.');
  }

  // Lessons first, so the server knows a lesson before a person names it (D46).
  if (toWrite.length > 0) {
    const { error: writeError } = await db
      .from('lessons_catalog')
      .upsert(toWrite, { onConflict: 'lesson_id' });
    if (writeError) fail(`Publishing failed: ${writeError.message}`);
    out(`Published ${toWrite.length} rows to ${target}.`);
  }

  if (personChanges.upsert.length > 0) {
    const { error } = await db
      .from('people_lessons')
      .upsert(personChanges.upsert, { onConflict: 'person_id,position' });
    if (error) fail(`Publishing people failed: ${error.message}`);
  }
  for (const r of personChanges.remove) {
    const { error } = await db.from('people_lessons').delete().match(r);
    if (error) fail(`Publishing people failed: ${error.message}`);
  }
  out(`People: ${personChanges.upsert.length} written, ${personChanges.remove.length} removed.`);
}

main().catch((e: unknown) =>
  fail(`Publishing failed: ${e instanceof Error ? e.message : String(e)}`),
);
