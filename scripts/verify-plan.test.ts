import { fullPlan, quickPlan, TSC_BUILD_INFO, type Changes } from './verify-plan';

const names = (c: Changes) => quickPlan(c).map((s) => s.name);
const uncommitted = (files: string[], deleted: string[] = []): Changes => ({
  files,
  deleted,
  since: { kind: 'uncommitted' },
});

describe('verify plans', () => {
  it('the full check keeps every step, with coverage, and an incremental type check', () => {
    const steps = fullPlan();
    expect(steps.map((s) => s.name)).toEqual([
      'typecheck',
      'lint',
      'test',
      'validate:content',
      'check:strings',
      'check:domain',
      'check:username-words',
    ]);
    expect(steps[0]?.args).toEqual([
      '--noEmit',
      '--incremental',
      '--tsBuildInfoFile',
      TSC_BUILD_INFO,
    ]);
    expect(steps[2]?.args).toEqual(['--ci', '--coverage']);
  });

  it('quick: a component change type checks, lints that file and runs its related tests', () => {
    const steps = quickPlan(uncommitted(['src/features/support/SupportScreen.tsx']));
    expect(steps.map((s) => s.name)).toEqual([
      'typecheck',
      'lint (changed files)',
      'test (related)',
    ]);
    expect(steps[1]?.args).toEqual(['lint', 'src/features/support/SupportScreen.tsx']);
    expect(steps[2]?.args).toEqual(['--ci', '--passWithNoTests', '--onlyChanged']);
  });

  it('quick: committed work uses --changedSince', () => {
    const steps = quickPlan({ files: ['src/lib/log.ts'], since: { kind: 'ref', ref: 'HEAD~1' } });
    expect(steps.find((s) => s.tool === 'jest')?.args).toContain('--changedSince=HEAD~1');
  });

  it('quick: strings, lessons, domain and username words run only when their files changed', () => {
    expect(names(uncommitted(['docs/overview.md']))).toEqual(['typecheck', 'test (related)']);
    expect(names(uncommitted(['src/i18n/locales/hy.json']))).toContain('check:strings');
    expect(names(uncommitted(['content/courses/simple/l1.json']))).toContain('validate:content');
    expect(names(uncommitted(['src/domain/streak.ts']))).toContain('check:domain');
    expect(names(uncommitted(['src/domain/data/reserved.json']))).toContain('check:username-words');
    expect(names(uncommitted(['src/features/support/SupportScreen.tsx']))).not.toContain(
      'check:domain',
    );
  });

  it('quick: a deleted file is not linted, and a test setup change runs every test', () => {
    expect(names(uncommitted(['src/old.ts'], ['src/old.ts']))).not.toContain(
      'lint (changed files)',
    );
    expect(names(uncommitted(['jest.config.js']))).toContain('test (all: test setup changed)');
    expect(names(uncommitted(['package.json']))).toContain('test (all: test setup changed)');
  });
});
