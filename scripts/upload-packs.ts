import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';

import { createClient } from '@supabase/supabase-js';

import { PACK_BUCKET } from '../src/content/packFormat';
import { targetFromArgs, writePacks } from './build-packs';
import { connectionFor } from './connection';

// npm run packs:upload -- --target local|dev|prod
// 1. Publishes the catalog first (catalog:publish), so the server knows every lesson a phone can
//    download before any phone has it (D7, D46).
// 2. Builds the packs (levels 2+; prod: approved only) into dist/packs/<target>/.
// 3. Uploads them to the public Storage bucket `content`, the manifest last, so a phone never sees
//    a manifest naming a file that isn't there yet (R24). Old pack files stay: a phone in the
//    middle of a download still finds them.

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

const target = targetFromArgs('Usage: npm run packs:upload -- --target local|dev|prod');

const catalog = spawnSync(`npm run catalog:publish -- --target ${target}`, {
  stdio: 'inherit',
  shell: true,
});
if (catalog.status !== 0) fail('The catalog was not published, so no packs were uploaded.');

const built = writePacks(target);
const connection = connectionFor(target, 'uploading packs');
const db = createClient(connection.url, connection.key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function main() {
  const out = (line: string) => process.stdout.write(`${line}\n`);
  out(`Packs → ${target} (${connection.url}), bucket "${PACK_BUCKET}"`);
  for (const f of built.files) out(`  ${f.path}`);
  out(`${built.files.length} packs and ${built.manifest.path}`);

  if (target !== 'local') {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`Upload these packs to ${target}? Type "yes": `);
    rl.close();
    if (answer.trim() !== 'yes') fail('Nothing uploaded.');
  }

  const bucket = db.storage.from(PACK_BUCKET);
  for (const f of built.files) {
    // The name carries the hash, so the file never changes: it may be cached for a long time.
    const { error } = await bucket.upload(f.path, f.text, {
      contentType: 'application/json',
      cacheControl: '31536000',
      upsert: true,
    });
    if (error) fail(`Uploading ${f.path} failed: ${error.message}. The manifest was not changed.`);
  }
  // Short cache: phones should see a new manifest within a minute.
  const { error } = await bucket.upload(built.manifest.path, built.manifest.text, {
    contentType: 'application/json',
    cacheControl: '60',
    upsert: true,
  });
  if (error) fail(`Uploading the manifest failed: ${error.message}.`);
  out(`Uploaded ${built.files.length} packs and the manifest to ${target}.`);
}

main().catch((e: unknown) =>
  fail(`Uploading failed: ${e instanceof Error ? e.message : String(e)}`),
);
