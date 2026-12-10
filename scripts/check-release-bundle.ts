import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ROOT } from './content-files';

// npm run check:release-bundle [-- preview|production|development]
// D69: builds the real JavaScript bundle the way a build would (expo export, Android) for each
// channel and searches it for the test course. Exit 1 if a preview or production bundle has it,
// or if the development bundle lacks it (then the check itself is broken).

const MARKERS = ['tst-1-01', 'tst-1-02'];
const channels =
  process.argv.slice(2).length > 0 ? process.argv.slice(2) : ['preview', 'production'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? files(full) : [full];
  });
}

let failed = false;
for (const channel of channels) {
  const out = mkdtempSync(join(tmpdir(), 'bible-steps-bundle-'));
  process.stdout.write(`Exporting the ${channel} bundle…\n`);
  const run = spawnSync(
    'npx',
    ['expo', 'export', '--platform', 'android', '--no-bytecode', '--output-dir', out],
    {
      cwd: ROOT,
      shell: process.platform === 'win32',
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, EXPO_PUBLIC_CONTENT_CHANNEL: channel },
    },
  );
  if (run.status !== 0) {
    process.stderr.write(`expo export failed for ${channel}\n`);
    failed = true;
    continue;
  }
  const text = files(out)
    .filter((f) => f.endsWith('.js'))
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n');
  rmSync(out, { recursive: true, force: true });
  const found = MARKERS.filter((m) => text.includes(m));
  const ok = channel === 'development' ? found.length > 0 : found.length === 0;
  process.stdout.write(
    `${ok ? 'OK' : 'FAIL'} ${channel}: test course ${found.length > 0 ? `found (${found.join(', ')})` : 'not found'}\n`,
  );
  if (!ok) failed = true;
}
process.exit(failed ? 1 : 0);
