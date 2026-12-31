import { spawnSync } from 'node:child_process';

import { readJsonFiles, jsonPaths } from './content-files';
import { approvedSummary, gateRuns } from './releaseGate';

// npm run check:release — D99: a production build or update fails if an approved lesson or an app
// text is missing in any app language. EAS runs it after installing packages (eas-build-post-install
// with --eas-hook), where it checks production builds only.

const fromEasHook = process.argv.includes('--eas-hook');
const channel = process.env.EXPO_PUBLIC_CONTENT_CHANNEL;
if (!gateRuns(fromEasHook, channel)) {
  process.stdout.write(`Release gate: skipped for the ${String(channel)} channel\n`);
  process.exit(0);
}

const run = (script: string) =>
  spawnSync(`npx tsx ${script}`, {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, EXPO_PUBLIC_CONTENT_CHANNEL: 'production' },
  }).status ?? 1;

const content = run('scripts/validate-content.ts');
const strings = run('scripts/check-strings.ts');
for (const line of approvedSummary(readJsonFiles(jsonPaths('content/courses')).files)) {
  process.stdout.write(`${line}\n`);
}
const ok = content === 0 && strings === 0;
process.stdout.write(`Release gate (production): ${ok ? 'PASS' : 'FAIL'}\n`);
process.exit(ok ? 0 : 1);
