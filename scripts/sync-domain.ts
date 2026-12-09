import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// npm run sync:domain — copy the business rules into the Edge Functions (D23).
// npm run check:domain — fail if the copies differ from src/domain (part of npm run verify).

const ROOT = join(__dirname, '..');
const SOURCE = 'src/domain';
const TARGET = 'supabase/functions/_shared/domain';

const isRuleFile = (name: string) => name.endsWith('.ts') && !name.endsWith('.test.ts');

function header(name: string): string {
  return (
    `// GENERATED – do not edit. Copied from ${SOURCE}/${name} by \`npm run sync:domain\` (D23).\n` +
    `// Change the source file, then run \`npm run sync:domain\`.\n\n`
  );
}

/** The files the target folder should hold: name → content. */
function expectedCopies(): Map<string, string> {
  const copies = new Map<string, string>();
  for (const name of readdirSync(join(ROOT, SOURCE)).filter(isRuleFile).sort()) {
    const source = readFileSync(join(ROOT, SOURCE, name), 'utf8').replace(/\r\n/g, '\n');
    copies.set(name, header(name) + source);
  }
  return copies;
}

function currentCopies(): Map<string, string> {
  const copies = new Map<string, string>();
  let names: string[] = [];
  try {
    names = readdirSync(join(ROOT, TARGET));
  } catch {
    return copies; // Not generated yet.
  }
  for (const name of names) copies.set(name, readFileSync(join(ROOT, TARGET, name), 'utf8'));
  return copies;
}

const expected = expectedCopies();
const current = currentCopies();
const stale = [...expected]
  .filter(([name, content]) => current.get(name) !== content)
  .map(([n]) => n);
const extra = [...current.keys()].filter((name) => !expected.has(name));

if (process.argv.includes('--check')) {
  if (stale.length === 0 && extra.length === 0) {
    process.stdout.write(`Domain copies (${TARGET}): ${expected.size} files, up to date\n`);
    process.exit(0);
  }
  for (const name of stale) process.stderr.write(`Out of date or missing: ${TARGET}/${name}\n`);
  for (const name of extra) process.stderr.write(`No source in ${SOURCE}: ${TARGET}/${name}\n`);
  process.stderr.write('Run `npm run sync:domain` and commit the result (D23).\n');
  process.exit(1);
}

mkdirSync(join(ROOT, TARGET), { recursive: true });
for (const name of stale) writeFileSync(join(ROOT, TARGET, name), expected.get(name) ?? '');
for (const name of extra) rmSync(join(ROOT, TARGET, name));
process.stdout.write(
  `Domain copies (${TARGET}): ${stale.length} written, ${extra.length} removed, ${expected.size} in all\n`,
);
