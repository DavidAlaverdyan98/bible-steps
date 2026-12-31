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

// D92: the test payment source (the fake store) must never be inside a preview or production build.

export const TEST_SOURCE_FILE = 'src/features/support/fakeSupportSource.ts';
/** The only app files allowed to import the test payment source; Metro swaps both outside development. */
export const TEST_SOURCE_GATES = [
  'src/features/support/devSupport.ts',
  'src/features/dev/SupportDevPanel.tsx',
] as const;
/** TEST_SOURCE_MARKER in fakeSupportSource.ts; check:release-bundle searches bundles for it. */
export const TEST_SOURCE_MARKER = 'dev-test-payment-source';
export const RELEASE_CHANNELS = ['preview', 'production'] as const;
export type ReleaseChannel = (typeof RELEASE_CHANNELS)[number];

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
 * Problems that would put the test payment source in a preview or production bundle. `files`: every
 * file under src/ (paths from the project root, with `/`). `bundledAs`: the file Metro really
 * bundles for `path` on a channel.
 */
export function testSourceProblems(
  files: readonly SourceFile[],
  bundledAs: (path: string, channel: ReleaseChannel) => string,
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
    for (const channel of RELEASE_CHANNELS) {
      const bundled = bundledAs(gate, channel);
      if (bundled === gate) {
        problems.push(`${gate} is bundled as is on the ${channel} channel`);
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
