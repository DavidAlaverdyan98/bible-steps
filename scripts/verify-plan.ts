// Which checks `npm run verify` and `npm run verify:quick` run. Pure: no files, no git, no spawn,
// so the choices are tested in verify-plan.test.ts. scripts/verify.ts runs the plan.

export type Tool = 'tsc' | 'expo' | 'jest' | 'tsx';

export type Step = {
  name: string;
  tool: Tool;
  args: string[];
  env?: Record<string, string>;
};

/** TypeScript's incremental cache, in .cache/ (Git ignores it; CI keeps it between runs). */
export const TSC_BUILD_INFO = '.cache/tsc/verify.tsbuildinfo';

const typecheck: Step = {
  name: 'typecheck',
  tool: 'tsc',
  args: ['--noEmit', '--incremental', '--tsBuildInfoFile', TSC_BUILD_INFO],
};
const content: Step = {
  name: 'validate:content',
  tool: 'tsx',
  args: ['scripts/validate-content.ts'],
  env: { EXPO_PUBLIC_CONTENT_CHANNEL: 'development' },
};
const strings: Step = { name: 'check:strings', tool: 'tsx', args: ['scripts/check-strings.ts'] };
const domain: Step = {
  name: 'check:domain',
  tool: 'tsx',
  args: ['scripts/sync-domain.ts', '--check'],
};
const usernameWords: Step = {
  name: 'check:username-words',
  tool: 'tsx',
  args: ['scripts/username-words.ts', '--check'],
};

/** The full check: every test with coverage, every file. Same steps as before, plus caches. */
export function fullPlan(): Step[] {
  return [
    typecheck,
    // expo lint keeps ESLint's cache between runs by default.
    { name: 'lint', tool: 'expo', args: ['lint'] },
    { name: 'test', tool: 'jest', args: ['--ci', '--coverage'] },
    content,
    strings,
    domain,
    usernameWords,
  ];
}

/** What changed: project-relative paths with `/`. */
export type Changes = {
  files: readonly string[];
  /** Of those, the ones deleted: they still trigger checks but can't be linted. */
  deleted?: readonly string[];
  /** Uncommitted work: jest --onlyChanged. A Git ref: jest --changedSince=<ref>. */
  since: { kind: 'uncommitted' } | { kind: 'ref'; ref: string };
};

const LINTED = /^(src|app|components)\/.*\.(js|jsx|ts|tsx|mjs|cjs)$/;
/** A change here can affect any test, so the quick check runs them all (without coverage). */
const TEST_SETUP =
  /^(package\.json|package-lock\.json|jest\.config\.js|jest\.setup\.ts|babel\.config\.js|tsconfig\.json)$/;
const CONTENT =
  /^(content\/|src\/content\/|scripts\/(validate-content|content-files|test-course)\.ts$|scripts\/metro-dev-content\.js$)/;
const STRINGS = /^(src\/i18n\/locales\/|scripts\/(check-strings|strings)\.ts$)/;
const DOMAIN = /^(src\/domain\/|supabase\/functions\/_shared\/domain\/|scripts\/sync-domain\.ts$)/;
const USERNAME_WORDS =
  /^(src\/domain\/data\/|src\/domain\/username\.ts$|supabase\/migrations\/|scripts\/username-words\.ts$)/;

/**
 * The quick check for daily work: type check (incremental), lint on the changed files, the tests
 * related to the changed files, and the other checks only if their files changed.
 */
export function quickPlan(changes: Changes): Step[] {
  const { files, since } = changes;
  const any = (re: RegExp) => files.some((f) => re.test(f));
  const lintFiles = files.filter((f) => LINTED.test(f) && !changes.deleted?.includes(f));
  const related =
    since.kind === 'uncommitted' ? ['--onlyChanged'] : [`--changedSince=${since.ref}`];
  const steps: Step[] = [typecheck];
  if (lintFiles.length > 0)
    steps.push({ name: 'lint (changed files)', tool: 'expo', args: ['lint', ...lintFiles] });
  steps.push(
    any(TEST_SETUP)
      ? { name: 'test (all: test setup changed)', tool: 'jest', args: ['--ci'] }
      : { name: 'test (related)', tool: 'jest', args: ['--ci', '--passWithNoTests', ...related] },
  );
  if (any(CONTENT)) steps.push(content);
  if (any(STRINGS)) steps.push(strings);
  if (any(DOMAIN)) steps.push(domain);
  if (any(USERNAME_WORDS)) steps.push(usernameWords);
  return steps;
}
