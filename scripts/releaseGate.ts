// The release gate (D99): what `npm run check:release` checks before a production build or update.
// Pure: the runner (release-gate.ts) reads the files and runs the checks.

import { LANGUAGES, type Lang } from '../src/domain/languages.ts';

/**
 * Whether the gate runs. By hand (`npm run check:release`) it always does. As the EAS build hook it
 * runs only for builds that show production content: development and preview builds may still lack
 * a language (D32).
 */
export function gateRuns(fromEasHook: boolean, channel: string | undefined): boolean {
  return !fromEasHook || channel === undefined || channel === '' || channel === 'production';
}

type LessonFile = { path: string; data: unknown };

/** Approved lessons per course and language: one line per course, every language named. */
export function approvedSummary(files: readonly LessonFile[]): string[] {
  const counts = new Map<string, Record<Lang, number>>();
  for (const { data } of files) {
    if (typeof data !== 'object' || data === null) continue;
    const { course, lang, status } = data as Record<string, unknown>;
    if (typeof course !== 'string' || typeof lang !== 'string' || status !== 'approved') continue;
    const row =
      counts.get(course) ??
      (Object.fromEntries(LANGUAGES.map((l) => [l, 0])) as Record<Lang, number>);
    if ((LANGUAGES as readonly string[]).includes(lang)) row[lang as Lang] += 1;
    counts.set(course, row);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([course, row]) => `${course}: ${LANGUAGES.map((l) => `${l} ${row[l]}`).join(', ')} approved`,
    );
}

// D92, D106: the test payment source (the fake store) must never be inside a store-test or production
// build. Preview builds have it (D106), and use it only when the installed build's channel is preview.

export const TEST_SOURCE_FILE = 'src/features/support/fakeSupportSource.ts';
/**
 * The only app files allowed to import the test payment source. Metro swaps the dev gallery's panel
 * outside development, and devSupport.ts outside development and preview (D106).
 */
export const TEST_SOURCE_GATES = [
  'src/features/support/devSupport.ts',
  'src/features/dev/SupportDevPanel.tsx',
] as const;
/** TEST_SOURCE_MARKER in fakeSupportSource.ts; check:release-bundle searches bundles for it. */
export const TEST_SOURCE_MARKER = 'dev-test-payment-source';
/** The bundles checked: a preview build or update, a store-test build, a production build or update. */
export const RELEASE_TARGETS = ['preview', 'store-test', 'production'] as const;
export type ReleaseTarget = (typeof RELEASE_TARGETS)[number];
/** What Metro reads for each target (EXPO_PUBLIC_CONTENT_CHANNEL, EXPO_PUBLIC_BUILD_PROFILE). */
export const TARGET_ENV: Record<ReleaseTarget, { channel: string; buildProfile?: string }> = {
  preview: { channel: 'preview' },
  'store-test': { channel: 'preview', buildProfile: 'store-test' },
  production: { channel: 'production' },
};
/** D106: the one gate a release bundle may keep as is: devSupport.ts, in preview bundles only. */
const AS_IS_ALLOWED: Readonly<Record<string, readonly ReleaseTarget[]>> = {
  'src/features/support/devSupport.ts': ['preview'],
};

/**
 * Whether the test-source check runs. By hand always; as the EAS build hook for every build except
 * development ones (preview builds too, unlike the language checks).
 */
export function testSourceCheckRuns(fromEasHook: boolean, channel: string | undefined): boolean {
  return !fromEasHook || channel !== 'development';
}

type SourceFile = { path: string; text: string };

const IMPORTS_TEST_SOURCE = /['"][^'"]*\/fakeSupportSource(\.ts)?['"]/;
const isTest = (path: string) => /\.test\.tsx?$/.test(path);

/**
 * Problems that would put the test payment source in a store-test or production bundle (or the dev
 * gallery's panel in any release bundle). `files`: every file under src/ (paths from the project
 * root, with `/`). `bundledAs`: the file Metro really bundles for `path` for a target.
 */
export function testSourceProblems(
  files: readonly SourceFile[],
  bundledAs: (path: string, target: ReleaseTarget) => string,
): string[] {
  const problems: string[] = [];
  const byPath = new Map(files.map((f) => [f.path, f.text]));
  const gates: readonly string[] = TEST_SOURCE_GATES;
  if (!byPath.get(TEST_SOURCE_FILE)?.includes(TEST_SOURCE_MARKER)) {
    problems.push(`${TEST_SOURCE_FILE} lost its marker "${TEST_SOURCE_MARKER}"`);
  }
  for (const { path, text } of files) {
    if (path === TEST_SOURCE_FILE || isTest(path) || gates.includes(path)) continue;
    if (IMPORTS_TEST_SOURCE.test(text)) {
      problems.push(`${path} imports the test payment source; only ${gates.join(' and ')} may`);
    }
  }
  for (const gate of gates) {
    for (const channel of RELEASE_TARGETS) {
      const bundled = bundledAs(gate, channel);
      if (bundled === gate) {
        if (!AS_IS_ALLOWED[gate]?.includes(channel))
          problems.push(`${gate} is bundled as is in a ${channel} build`);
        continue;
      }
      const twin = byPath.get(bundled);
      if (twin === undefined)
        problems.push(`${bundled} (the ${channel} twin of ${gate}) is missing`);
      else if (IMPORTS_TEST_SOURCE.test(twin) || twin.includes(TEST_SOURCE_MARKER)) {
        problems.push(`${bundled} must not import or name the test payment source`);
      }
    }
  }
  return problems;
}

/**
 * D106: the run-time rule (`testPaymentsOn` in src/config/supportFlag.ts) must never turn the test
 * payment source on in a store-test or production build, whatever else is true.
 */
export function testPaymentRuleProblems(
  rule: (s: {
    isDev: boolean;
    devFakeStore: boolean;
    hasTestSource: boolean;
    buildChannel: string | null;
    storeTest: boolean;
  }) => boolean,
): string[] {
  const problems: string[] = [];
  for (const buildChannel of ['production', 'store-test', null]) {
    for (const storeTest of [false, true]) {
      if (rule({ isDev: false, devFakeStore: true, hasTestSource: true, buildChannel, storeTest }))
        problems.push(
          `test payments would run in a release build on the ${String(buildChannel)} channel`,
        );
    }
  }
  if (
    rule({
      isDev: false,
      devFakeStore: true,
      hasTestSource: true,
      buildChannel: 'preview',
      storeTest: true,
    })
  )
    problems.push('test payments would run in a build with the store-test marker');
  if (
    rule({
      isDev: false,
      devFakeStore: true,
      hasTestSource: false,
      buildChannel: 'preview',
      storeTest: false,
    })
  )
    problems.push('test payments would run in a bundle without the test payment source');
  return problems;
}

// D102: the store-test profile (Play internal testing, TestFlight) can never pass for production.

export const STORE_TEST = 'store-test';

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === 'object' && v !== null ? (v as Json) : {});

/**
 * Problems in eas.json that would let a store-test build reach everyone, or make production less
 * strict: store-test has its own update channel, preview content, the store-test marker, the dev
 * server's environment, and submits only to Play's internal track; production has none of that.
 */
export function easConfigProblems(eas: unknown): string[] {
  const problems: string[] = [];
  const build = obj(obj(eas).build);
  const test = obj(build[STORE_TEST]);
  const prod = obj(build.production);
  const preview = obj(build.preview);
  const testEnv = obj(test.env);
  const prodEnv = obj(prod.env);
  if (Object.keys(test).length === 0) problems.push('eas.json has no store-test build profile');
  else {
    if (test.channel !== STORE_TEST)
      problems.push('store-test must use the update channel "store-test"');
    if (test.environment === 'production')
      problems.push('store-test must not use the production environment');
    if (testEnv.EXPO_PUBLIC_CONTENT_CHANNEL !== 'preview')
      problems.push('store-test must set EXPO_PUBLIC_CONTENT_CHANNEL=preview');
    if (testEnv.EXPO_PUBLIC_BUILD_PROFILE !== STORE_TEST)
      problems.push('store-test must set EXPO_PUBLIC_BUILD_PROFILE=store-test');
    if (test.developmentClient === true)
      problems.push('store-test must not be a development client');
  }
  if (prod.channel !== 'production')
    problems.push('production must use the update channel "production"');
  // D106: only builds on the preview channel use the test payment source.
  if (Object.keys(preview).length > 0 && preview.channel !== 'preview')
    problems.push('preview must use the update channel "preview"');
  for (const [name, profile] of Object.entries(build)) {
    if (name !== 'preview' && obj(profile).channel === 'preview')
      problems.push(`only the preview profile may use the update channel "preview" (${name} does)`);
  }
  if (prodEnv.EXPO_PUBLIC_CONTENT_CHANNEL !== 'production')
    problems.push('production must set EXPO_PUBLIC_CONTENT_CHANNEL=production');
  if ('EXPO_PUBLIC_BUILD_PROFILE' in prodEnv)
    problems.push('production must not set EXPO_PUBLIC_BUILD_PROFILE');
  for (const [name, profile] of Object.entries(build)) {
    if (name !== STORE_TEST && obj(obj(profile).env).EXPO_PUBLIC_BUILD_PROFILE === STORE_TEST) {
      problems.push(
        `only the store-test profile may set EXPO_PUBLIC_BUILD_PROFILE=store-test (${name} does)`,
      );
    }
  }
  const submit = obj(obj(obj(eas).submit)[STORE_TEST]);
  if (obj(submit.android).track !== 'internal') {
    problems.push('store-test must submit to Google Play\'s "internal" track only');
  }
  return problems;
}

/**
 * Problems with the build EAS is making now (EAS_BUILD_PROFILE, the content channel and
 * EXPO_PUBLIC_BUILD_PROFILE it really got, from eas.json and the EAS environment together).
 */
export function buildProblems(
  profile: string | undefined,
  channel: string | undefined,
  buildProfile: string | undefined,
): string[] {
  const problems: string[] = [];
  if (profile === STORE_TEST) {
    if (channel !== 'preview')
      problems.push(`a store-test build got the content channel "${String(channel)}"`);
    if (buildProfile !== STORE_TEST)
      problems.push('a store-test build lost EXPO_PUBLIC_BUILD_PROFILE=store-test');
  } else if (buildProfile === STORE_TEST) {
    problems.push(`the ${String(profile)} build got EXPO_PUBLIC_BUILD_PROFILE=store-test`);
  }
  if (profile === 'production' && channel !== 'production') {
    problems.push(`a production build got the content channel "${String(channel)}"`);
  }
  return problems;
}
