import { execSync } from 'node:child_process';
import { join } from 'node:path';

import { z } from 'zod';

import type { CatalogTarget } from './catalog';
import { ROOT } from './content-files';

/* Where the content scripts publish (catalog:publish, packs:upload). `local` uses the local stack's
   standard demo key from `supabase status`; `dev` and `prod` read their URL and secret key from
   .env.server.local only (never EXPO_PUBLIC_*). Nothing here prints a key. */

export type Connection = { url: string; key: string };

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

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

function cloudConnection(which: 'DEV' | 'PROD', purpose: string): Connection {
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
    fail(`SUPABASE_${which}_SECRET_KEY is a publishable key; ${purpose} needs the secret key.`);
  }
  return { url, key };
}

/** The URL and secret key of a target; `purpose` names what needs it in error messages. */
export function connectionFor(target: CatalogTarget, purpose: string): Connection {
  if (target === 'local') return localConnection();
  return cloudConnection(target === 'dev' ? 'DEV' : 'PROD', purpose);
}
