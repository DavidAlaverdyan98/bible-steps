import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';

import { readJsonFiles, jsonPaths, ROOT } from './content-files';
import {
  approvedSummary,
  gateRuns,
  testSourceCheckRuns,
  testSourceProblems,
  type ReleaseChannel,
} from './releaseGate';

// npm run check:release — D99: a production build or update fails if an approved lesson or an app
// text is missing in any app language. D92: no build but a development one may contain the test
// payment source. EAS runs it after installing packages (eas-build-post-install with --eas-hook):
// the language checks for production builds, the test-source check for preview and production.

// metro-dev-content.js is the CommonJS file metro.config.js uses: the same swaps a build makes.
const { guardTestCourse } = createRequire(__filename)('./metro-dev-content') as {
  guardTestCourse: (
    channel: () => string,
  ) => (
    context: { resolveRequest: () => { type: string; filePath: string } },
    moduleName: string,
    platform: string,
  ) => { type: string; filePath: string };
};

const fromEasHook = process.argv.includes('--eas-hook');
const channel = process.env.EXPO_PUBLIC_CONTENT_CHANNEL;

function sourceFiles(dir: string): { path: string; text: string }[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    if (!/\.(ts|tsx|js)$/.test(name)) return [];
    return [{ path: relative(ROOT, full).replaceAll('\\', '/'), text: readFileSync(full, 'utf8') }];
  });
}

/** D92: the test payment source stays out of preview and production bundles. */
function testSourceCheck(): boolean {
  const bundledAs = (path: string, release: ReleaseChannel) => {
    const filePath = resolve(ROOT, path);
    const got = guardTestCourse(() => release)(
      { resolveRequest: () => ({ type: 'sourceFile', filePath }) },
      path,
      'android',
    );
    return relative(ROOT, got.filePath).replaceAll('\\', '/');
  };
  const problems = testSourceProblems(sourceFiles(join(ROOT, 'src')), bundledAs);
  for (const p of problems) process.stdout.write(`  ${p}\n`);
  process.stdout.write(
    `Test payment source kept out of preview and production: ${problems.length === 0 ? 'PASS' : 'FAIL'}\n`,
  );
  return problems.length === 0;
}

const testSourceOk = testSourceCheckRuns(fromEasHook, channel) ? testSourceCheck() : true;

if (!gateRuns(fromEasHook, channel)) {
  process.stdout.write(
    `Release gate: language checks skipped for the ${String(channel)} channel\n`,
  );
  process.exit(testSourceOk ? 0 : 1);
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
const ok = content === 0 && strings === 0 && testSourceOk;
process.stdout.write(`Release gate (production): ${ok ? 'PASS' : 'FAIL'}\n`);
process.exit(ok ? 0 : 1);
