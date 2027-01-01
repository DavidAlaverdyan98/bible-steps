import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { approvedOnDisk, isBundledLesson, jsonPaths, readJsonFiles, ROOT } from './content-files';
import { containsPaidExercise, paidExerciseIds } from './heroRelease';
import { isTestCourseFile } from '../src/content/devOnly';
import { LessonSchema } from '../src/content/schema';

// npm run check:release-bundle [-- preview|store-test|production|development]
// D69, D81: builds the real JavaScript bundle the way a build would (expo export, Android) for each
// channel and searches it for the test course, dev-only local test credentials, the dev-only
// "Show all levels" switch (D95) and the test payment source (D92). Exit 1 if a
// preview or production bundle has any of them, or if the development bundle lacks them (then the
// check itself is broken). Audit issue 12: the production bundle has no text of a lesson that isn't
// approved (its title); preview and development bundles must have it (or the check is broken).
// D106: the test payment source must be in the preview bundle (preview builds pay with it) and
// never in the store-test (preview content, EXPO_PUBLIC_BUILD_PROFILE=store-test) or production one.

// The test course's lesson IDs and its title, "TEST – do not ship" (content/courses/test-course).
const TEST_COURSE_MARKERS = ['tst-1-01', 'tst-1-02', 'do not ship'];
const LOCAL_AUTH_MARKERS = ['local.test', 'bible-steps-local-dev-pass-1'];
// D95: ALL_LEVELS_MARKER in src/features/dev/allLevels.tsx.
const ALL_LEVELS_MARKERS = ['dev-show-all-levels'];
// D92: TEST_SOURCE_MARKER in src/features/support/fakeSupportSource.ts (the test payment source).
const TEST_SOURCE_MARKERS = ['dev-test-payment-source'];
const paidIds = paidExerciseIds();
// Audit issue 12: the title of every bundled lesson that isn't approved.
const drafts = readJsonFiles(
  jsonPaths('content/courses').filter(
    (p) => isBundledLesson(p) && !isTestCourseFile(p) && !approvedOnDisk(p),
  ),
).files.map(({ data }) => LessonSchema.parse(data));
// Two Adam and Eve titles also appear in Deeper Bible's public level descriptions. Check
// every draft's exercise IDs, plus every title that isn't already in course metadata.
const courseText = jsonPaths('content/courses')
  .filter((p) => p.endsWith('/course.json') && !isTestCourseFile(p))
  .map((p) => readFileSync(join(ROOT, p), 'utf8')).join('\n');
const draftTitles = drafts.map((l) => l.title).filter((title) => !courseText.includes(title));
const draftExercises = new Set(drafts.flatMap((l) => l.exercises.map((e) => e.id)));
// Metro writes non-ASCII text as \uXXXX escapes; read them back before searching.
const unescape = (text: string) =>
  text.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));

const channels =
  process.argv.slice(2).length > 0
    ? process.argv.slice(2)
    : ['preview', 'store-test', 'production'];

/** The EXPO_PUBLIC_ values a target's bundle is made with (store-test: preview content, D102). */
const bundleEnv = (target: string) =>
  target === 'store-test'
    ? { EXPO_PUBLIC_CONTENT_CHANNEL: 'preview', EXPO_PUBLIC_BUILD_PROFILE: 'store-test' }
    : { EXPO_PUBLIC_CONTENT_CHANNEL: target, EXPO_PUBLIC_BUILD_PROFILE: '' };

/** Whether the target's bundle must have these markers (true), or must not (false). */
const mustHave = (target: string, label: string) =>
  target === 'development' || (target === 'preview' && label === 'test payment source');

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
        env: { ...process.env, ...bundleEnv(channel) },
      },
    );
    if (run.status !== 0) {
      process.stderr.write(`expo export failed for ${channel}\n`);
      failed = true;
      continue;
    }
    const text = files(out)
      .filter((f) => f.endsWith('.js'))
      .map((f) => unescape(readFileSync(f, 'utf8')))
      .join('\n');

    const leaked = containsPaidExercise(text, paidIds);
    process.stdout.write(`${leaked ? 'FAIL' : 'OK'} ${channel}: paid Heroes exercises ${leaked ? 'found' : 'absent'}\n`);
    if (leaked) failed = true;
    const present = new Set(text.match(/[a-z]{2,3}-\d+-\d+-e\d+/g) ?? []);
    const draftCount = [...draftExercises].filter((id) => present.has(id)).length;
    const expected = channel === 'production' ? 0 : draftExercises.size;
    if (draftCount !== expected) {
      process.stderr.write(`FAIL ${channel}: ${draftCount} draft exercises found, expected ${expected}\n`);
      failed = true;
    }
    if (draftTitles.length > 0) {
      const found = draftTitles.filter((title) => text.includes(title)).length;
      const ok = channel === 'production' ? found === 0 : found > 0;
      process.stdout.write(
        `${ok ? 'OK' : 'FAIL'} ${channel}: ${found} of ${draftTitles.length} unapproved lesson titles found\n`,
      );
      if (!ok) failed = true;
    }

    for (const [label, markers] of [
      ['test course', TEST_COURSE_MARKERS],
      ['local dev sign-in', LOCAL_AUTH_MARKERS],
      ['"Show all levels" switch', ALL_LEVELS_MARKERS],
      ['test payment source', TEST_SOURCE_MARKERS],
    ] as const) {
      const found = markers.filter((m) => text.includes(m));
      const ok = mustHave(channel, label) ? found.length === markers.length : found.length === 0;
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
