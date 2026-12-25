// npm run verify          — the full check (before a merge, at the end of a task; CI runs it).
// npm run verify:quick    — the quick check for daily work, on what changed:
//   uncommitted changes if there are any, otherwise the last commit;
//   `npm run verify:quick -- --since=<ref>` checks everything changed since <ref>.
// Each step is timed. Tools run through Node itself (no shell), so it works the same on Windows
// and Linux. The full check stops at the first failure; the quick one runs every step and then
// fails if any failed. Either way the exit code is 1 when something failed.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { fullPlan, quickPlan, type Changes, type Step, type Tool } from './verify-plan';

const ROOT = join(__dirname, '..');
const BIN: Record<Tool, string> = {
  tsc: 'node_modules/typescript/bin/tsc',
  expo: 'node_modules/expo/bin/cli',
  jest: 'node_modules/jest/bin/jest.js',
  tsx: 'node_modules/tsx/dist/cli.mjs',
};

function git(args: string[]): string[] {
  const out = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  if (out.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${out.stderr.trim()}`);
  return out.stdout
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

function changes(sinceArg: string | undefined): Changes {
  const untracked = git(['ls-files', '--others', '--exclude-standard']);
  if (sinceArg) {
    return {
      files: [...new Set([...git(['diff', '--name-only', sinceArg]), ...untracked])],
      since: { kind: 'ref', ref: sinceArg },
    };
  }
  const uncommitted = git(['diff', '--name-only', 'HEAD']);
  // Untracked files of David's own (docs/presentation, sketches) never match a check.
  if (uncommitted.length > 0 || untracked.some((f) => !f.startsWith('docs/'))) {
    return { files: [...new Set([...uncommitted, ...untracked])], since: { kind: 'uncommitted' } };
  }
  return {
    files: git(['diff', '--name-only', 'HEAD~1', 'HEAD']),
    since: { kind: 'ref', ref: 'HEAD~1' },
  };
}

/** The changed files that no longer exist. */
const withDeleted = (c: Changes): Changes => ({
  ...c,
  deleted: c.files.filter((f) => !existsSync(join(ROOT, f))),
});

function run(step: Step): { ok: boolean; seconds: number } {
  const start = performance.now();
  const env = { ...process.env, ...step.env };
  const result = spawnSync(process.execPath, [join(ROOT, BIN[step.tool]), ...step.args], {
    cwd: ROOT,
    env,
    stdio: 'inherit',
  });
  return { ok: result.status === 0, seconds: (performance.now() - start) / 1000 };
}

function main() {
  const quick = process.argv.includes('--quick');
  const sinceArg = process.argv.find((a) => a.startsWith('--since='))?.slice('--since='.length);
  let steps: Step[];
  if (quick) {
    const c = withDeleted(changes(sinceArg));
    const what =
      c.since.kind === 'uncommitted' ? 'uncommitted changes' : `changes since ${c.since.ref}`;
    console.log(`verify:quick on ${what} (${c.files.length} files)`);
    steps = quickPlan(c);
  } else {
    steps = fullPlan();
  }
  for (const bin of Object.values(BIN)) {
    if (!existsSync(join(ROOT, bin))) throw new Error(`${bin} is missing: run npm install`);
  }

  const times: { name: string; ok: boolean; seconds: number }[] = [];
  for (const step of steps) {
    console.log(`\n▶ ${step.name}`);
    const r = run(step);
    times.push({ name: step.name, ...r });
    if (!r.ok && !quick) break;
  }

  const total = times.reduce((s, t) => s + t.seconds, 0);
  console.log(`\n${quick ? 'verify:quick' : 'verify'} times`);
  for (const t of times) {
    console.log(
      `  ${t.ok ? 'ok  ' : 'FAIL'}  ${t.name.padEnd(32)} ${t.seconds.toFixed(1).padStart(6)} s`,
    );
  }
  for (const s of steps.slice(times.length)) console.log(`  skip  ${s.name.padEnd(32)}`);
  console.log(`        ${'total'.padEnd(32)} ${total.toFixed(1).padStart(6)} s`);
  const failed = times.filter((t) => !t.ok);
  if (failed.length > 0) {
    console.log(
      `\nFailed: ${failed.map((t) => t.name).join(', ')}. Re-run only that step until it passes.`,
    );
    process.exit(1);
  }
}

main();
