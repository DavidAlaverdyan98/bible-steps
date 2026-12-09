import { execSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';

import { z } from 'zod';

// npm run functions:test — type-checks and lints the Edge Functions and runs their Deno tests against the
// local Supabase (D55). It starts `supabase functions serve` for the end-to-end test and stops it
// afterwards. Needs Docker and `npx supabase start`.

const isWindows = process.platform === 'win32';

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function localStack() {
  let raw: unknown;
  try {
    const out = execSync('npx supabase status -o json', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    raw = JSON.parse(out);
  } catch {
    fail('The local Supabase is not running. Start Docker, then: npx supabase start');
  }
  const status = z
    .object({
      API_URL: z.string(),
      FUNCTIONS_URL: z.string(),
      DB_URL: z.string(),
      ANON_KEY: z.string(),
      SERVICE_ROLE_KEY: z.string(),
    })
    .safeParse(raw);
  if (!status.success) fail('Could not read the local Supabase settings from `supabase status`.');
  return status.data;
}

/** Runs deno from the deno npm package (D55). */
function deno(args: string[], env: NodeJS.ProcessEnv = process.env): number {
  // One command string: with shell: true, Node wants no separate arguments (none have spaces).
  const r = spawnSync(['npx', 'deno', ...args].join(' '), { stdio: 'inherit', shell: true, env });
  return r.status ?? 1;
}

function stop(child: ChildProcess): void {
  if (child.pid === undefined) return;
  if (isWindows)
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else process.kill(-child.pid, 'SIGTERM');
}

/** Waits until the sync function answers (401 without a token means it is up). */
async function waitForFunctions(url: string, child: ChildProcess): Promise<void> {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) fail('`supabase functions serve` stopped before it was ready.');
    try {
      const res = await fetch(`${url}/sync`, { method: 'POST', body: '{}' });
      await res.body?.cancel();
      if (res.status === 401) return;
    } catch {
      // Not up yet.
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  fail('The functions did not start within 2 minutes.');
}

async function main() {
  const stack = localStack();
  const config = ['--config', 'supabase/functions/deno.json'];

  if (deno(['check', ...config, 'supabase/functions']) !== 0) fail('deno check failed.');
  if (deno(['lint', ...config, 'supabase/functions']) !== 0) fail('deno lint failed.');

  const serve = spawn('npx supabase functions serve', {
    stdio: ['ignore', 'ignore', 'inherit'],
    shell: true,
    detached: !isWindows,
  });
  let code = 1;
  try {
    await waitForFunctions(stack.FUNCTIONS_URL, serve);
    code = deno(
      [
        'test',
        ...config,
        '--allow-net',
        '--allow-env',
        '--allow-read',
        '--allow-sys',
        'supabase/functions',
      ],
      {
        ...process.env,
        SUPABASE_URL: stack.API_URL,
        SUPABASE_ANON_KEY: stack.ANON_KEY,
        SUPABASE_SERVICE_ROLE_KEY: stack.SERVICE_ROLE_KEY,
        SUPABASE_DB_URL: stack.DB_URL,
        FUNCTIONS_URL: stack.FUNCTIONS_URL,
      },
    );
  } finally {
    stop(serve);
  }
  process.exit(code);
}

void main();
