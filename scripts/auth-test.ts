import { spawn, spawnSync, type ChildProcess } from 'node:child_process';

// npm run auth:test — D105: starts `supabase functions serve` (delete-account is called for real),
// runs the local auth tests (scripts/auth-local-test.ts), then stops it. Needs Docker and
// `npx supabase start`. Local stack only.

const isWindows = process.platform === 'win32';
const FUNCTIONS_URL = 'http://127.0.0.1:54321/functions/v1';

function stop(child: ChildProcess): void {
  if (child.pid === undefined) return;
  if (isWindows)
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else process.kill(-child.pid, 'SIGTERM');
}

async function waitForServe(child: ChildProcess): Promise<void> {
  let serving = false;
  const watch = (chunk: Buffer) => {
    if (chunk.toString().includes('Serving functions on')) serving = true;
  };
  child.stdout?.on('data', watch);
  child.stderr?.on('data', watch);
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('`supabase functions serve` stopped.');
    if (serving) {
      try {
        const res = await fetch(`${FUNCTIONS_URL}/delete-account`, { method: 'POST', body: '{}' });
        await res.body?.cancel();
        if (res.status === 401) return;
      } catch {
        // Not up yet.
      }
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('The functions did not start within 2 minutes.');
}

async function main() {
  const serve = spawn('npx supabase functions serve', {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
    detached: !isWindows,
  });
  let code = 1;
  try {
    await waitForServe(serve);
    const run = spawnSync('npx tsx --test scripts/auth-local-test.ts', {
      stdio: 'inherit',
      shell: true,
    });
    code = run.status ?? 1;
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? e.message : 'auth:test failed'}\n`);
  } finally {
    stop(serve);
  }
  process.exit(code);
}

void main();
