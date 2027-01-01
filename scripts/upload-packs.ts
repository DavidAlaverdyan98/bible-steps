import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';

import { createClient } from '@supabase/supabase-js';

import { PACK_BUCKET, PRIVATE_PACK_BUCKET } from '../src/content/packFormat';
import { targetFromArgs, writePacks } from './build-packs';
import { publishPacks } from './packUpload';
import { connectionFor } from './connection';

// npm run packs:upload -- --target local|dev|prod
// Check both output sets and the private bucket before publishing (D108).
function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

const target = targetFromArgs('Usage: npm run packs:upload -- --target local|dev|prod');

const built = writePacks(target);
const connection = connectionFor(target, 'uploading packs');
const db = createClient(connection.url, connection.key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function main() {
  const out = (line: string) => process.stdout.write(`${line}\n`);
  out(
    `Packs → ${target} (${connection.url}), public "${PACK_BUCKET}", private "${PRIVATE_PACK_BUCKET}"`,
  );
  for (const f of [...built.files, ...built.premium.files]) out(`  ${f.path}`);
  out(
    `${built.files.length} public and ${built.premium.files.length} private packs, two manifests`,
  );

  if (target !== 'local') {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`Upload these packs to ${target}? Type "yes": `);
    rl.close();
    if (answer.trim() !== 'yes') fail('Nothing uploaded.');
  }

  await publishPacks(built, {
    async isPrivate(name) {
      const { data, error } = await db.storage.getBucket(name);
      return !error && data?.id === name && data.public === false;
    },
    publishCatalog() {
      const catalog = spawnSync(`npm run catalog:publish -- --target ${target}`, {
        stdio: 'inherit',
        shell: true,
      });
      if (catalog.status !== 0) fail('The catalog was not published, so no packs were uploaded.');
    },
    async upload(name, file, manifest) {
      const { error } = await db.storage.from(name).upload(file.path, file.text, {
        contentType: 'application/json',
        cacheControl: manifest || name === PRIVATE_PACK_BUCKET ? '60' : '31536000',
        upsert: true,
      });
      if (error) fail(`Uploading ${name}/${file.path} failed: ${error.message}`);
    },
  });
  out(
    `Uploaded ${built.files.length} public and ${built.premium.files.length} private packs to ${target}.`,
  );
}

main().catch((e: unknown) =>
  fail(`Uploading failed: ${e instanceof Error ? e.message : String(e)}`),
);
