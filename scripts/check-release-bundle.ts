import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ROOT } from './content-files';

// npm run check:release-bundle [-- preview|production|development]
// D69, D81: builds the real JavaScript bundle the way a build would (expo export, Android) for each
// channel and searches it for the test course, dev-only local test credentials, the dev-only
// "Show all levels" switch (D95) and the test payment source (D92). Exit 1 if a
// preview or production bundle has any of them, or if the development bundle lacks them (then the
// check itself is broken).

const TEST_COURSE_MARKERS = ['tst-1-01', 'tst-1-02'];
const LOCAL_AUTH_MARKERS = ['local.test', 'bible-steps-local-dev-pass-1'];
// D95: ALL_LEVELS_MARKER in src/features/dev/allLevels.tsx.
const ALL_LEVELS_MARKERS = ['dev-show-all-levels'];
// D92: TEST_SOURCE_MARKER in src/features/support/fakeSupportSource.ts (the test payment source).
const TEST_SOURCE_MARKERS = ['dev-test-payment-source'];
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
  try {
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

    for (const [label, markers] of [
      ['test course', TEST_COURSE_MARKERS],
      ['local dev sign-in', LOCAL_AUTH_MARKERS],
      ['"Show all levels" switch', ALL_LEVELS_MARKERS],
      ['test payment source', TEST_SOURCE_MARKERS],
    ] as const) {
      const found = markers.filter((m) => text.includes(m));
      const ok = channel === 'development' ? found.length === markers.length : found.length === 0;
      process.stdout.write(
        `${ok ? 'OK' : 'FAIL'} ${channel}: ${label} ${found.length > 0 ? `found (${found.join(', ')})` : 'not found'}\n`,
      );
      if (!ok) failed = true;
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}
process.exit(failed ? 1 : 0);
