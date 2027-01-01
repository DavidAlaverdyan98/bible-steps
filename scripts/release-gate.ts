import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';

import { readJsonFiles, jsonPaths, ROOT } from './content-files';
import { heroReleaseProblems } from './heroRelease';
import {
  approvedSummary,
  buildProblems,
  easConfigProblems,
  gateRuns,
  TARGET_ENV,
  testPaymentRuleProblems,
  testSourceCheckRuns,
  testSourceProblems,
  type ReleaseTarget,
} from './releaseGate';
import {
  constantProblems,
  rawEnvFrom,
  settingsCheckRuns,
  settingsProblems,
} from './releaseSettings';
import { INVITE_DOMAIN } from '../src/config/inviteDomain';
import { SUPPORT_EMAIL } from '../src/config/support';
import { testPaymentsOn } from '../src/config/supportFlag';

// npm run check:release — D99: a production build or update fails if an approved lesson or an app
// text is missing in any app language. D92: no build but a development one may contain the test
// payment source. EAS runs it after installing packages (eas-build-post-install with --eas-hook):
// the language checks for production builds, the test-source check for preview and production.
// D102: always checks that eas.json keeps store-test builds apart from production, and in EAS that
// the build being made got the values of its own profile. Audit issue 9: a store build
// (production or store-test) fails on a missing or placeholder setting; by hand the shipped
// constants are always checked, the EXPO_PUBLIC_ settings only with `-- --settings`.

// metro-dev-content.js is the CommonJS file metro.config.js uses: the same swaps a build makes.
const { guardTestCourse } = createRequire(__filename)('./metro-dev-content') as {
  guardTestCourse: (
    channel: () => string,
    buildProfile: () => string | undefined,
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

/**
 * D92, D106: the test payment source stays out of store-test and production bundles (preview ones
 * have it), and the run-time rule never turns it on there.
 */
function testSourceCheck(): boolean {
  const bundledAs = (path: string, target: ReleaseTarget) => {
    const filePath = resolve(ROOT, path);
    const { channel: targetChannel, buildProfile } = TARGET_ENV[target];
    const got = guardTestCourse(
      () => targetChannel,
      () => buildProfile,
    )({ resolveRequest: () => ({ type: 'sourceFile', filePath }) }, path, 'android');
    return relative(ROOT, got.filePath).replaceAll('\\', '/');
  };
  const problems = [
    ...testSourceProblems(sourceFiles(join(ROOT, 'src')), bundledAs),
    ...testPaymentRuleProblems(testPaymentsOn),
  ];
  for (const p of problems) process.stdout.write(`  ${p}\n`);
  process.stdout.write(
    `Test payment source kept out of store-test and production: ${problems.length === 0 ? 'PASS' : 'FAIL'}\n`,
  );
  return problems.length === 0;
}

/** D102: store-test builds stay apart from production. */
function profileCheck(): boolean {
  const eas: unknown = JSON.parse(readFileSync(join(ROOT, 'eas.json'), 'utf8'));
  const problems = [
    ...easConfigProblems(eas),
    ...(fromEasHook
      ? buildProblems(process.env.EAS_BUILD_PROFILE, channel, process.env.EXPO_PUBLIC_BUILD_PROFILE)
      : []),
  ];
  for (const p of problems) process.stdout.write(`  ${p}\n`);
  process.stdout.write(
    `Store-test builds kept apart from production: ${problems.length === 0 ? 'PASS' : 'FAIL'}\n`,
  );
  return problems.length === 0;
}

/** Audit issue 9: no store build with a missing or placeholder setting. Names only, no values. */
function settingsCheck(): boolean {
  const profile = process.env.EAS_BUILD_PROFILE;
  const checkEnv = settingsCheckRuns(fromEasHook, profile, process.argv.includes('--settings'));
  const storeBuild = checkEnv || !fromEasHook;
  if (!storeBuild) return true;
  const problems = [
    ...constantProblems({ SUPPORT_EMAIL, INVITE_DOMAIN }),
    ...(checkEnv ? settingsProblems(rawEnvFrom(process.env)) : []),
  ];
  for (const p of problems) process.stdout.write(`  ${p}\n`);
  const what = checkEnv ? 'Store settings and constants' : 'Store constants';
  process.stdout.write(
    `${what} real, no placeholders: ${problems.length === 0 ? 'PASS' : 'FAIL'}\n`,
  );
  return problems.length === 0;
}

const testSourceOk = testSourceCheckRuns(fromEasHook, channel) ? testSourceCheck() : true;
const profileOk = profileCheck();
const settingsOk = settingsCheck();
const heroProblems = heroReleaseProblems();
for (const p of heroProblems) process.stderr.write(`  ${p}\n`);
process.stdout.write(`Free Heroes bundle (D108): ${heroProblems.length ? 'FAIL' : 'PASS'}\n`);
const guardsOk = testSourceOk && profileOk && settingsOk && heroProblems.length === 0;

if (!gateRuns(fromEasHook, channel)) {
  process.stdout.write(
    `Release gate: language checks skipped for the ${String(channel)} channel\n`,
  );
  process.exit(guardsOk ? 0 : 1);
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
const ok = content === 0 && strings === 0 && guardsOk;
process.stdout.write(`Release gate (production): ${ok ? 'PASS' : 'FAIL'}\n`);
process.exit(ok ? 0 : 1);
