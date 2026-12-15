import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// npm run sync:domain — copy the business rules (and their data files) into the Edge Functions (D23).
// npm run check:domain — fail if the copies differ from src/domain (part of npm run verify).

const ROOT = join(__dirname, '..');
const SOURCE = 'src/domain';
const TARGET = 'supabase/functions/_shared/domain';
const DATA_DIR = 'data';

const isRuleFile = (name: string) => name.endsWith('.ts') && !name.endsWith('.test.ts');
const isDataFile = (name: string) => name.endsWith('.json');

function header(name: string): string {
  return (
    `// GENERATED – do not edit. Copied from ${SOURCE}/${name} by \`npm run sync:domain\` (D23).\n` +
    `// Change the source file, then run \`npm run sync:domain\`.\n\n`
  );
}

/** The files the target folder should hold: relative path (POSIX) → content. */
function expectedCopies(): Map<string, string> {
  const copies = new Map<string, string>();
  const sourceRoot = join(ROOT, SOURCE);
  for (const name of readdirSync(sourceRoot).filter(isRuleFile).sort()) {
    const source = readFileSync(join(sourceRoot, name), 'utf8').replace(/\r\n/g, '\n');
    copies.set(name, header(name) + source);
  }
  const dataRoot = join(sourceRoot, DATA_DIR);
  try {
    for (const name of readdirSync(dataRoot).filter(isDataFile).sort()) {
      const source = readFileSync(join(dataRoot, name), 'utf8').replace(/\r\n/g, '\n');
      copies.set(`${DATA_DIR}/${name}`, source);
    }
  } catch {
    // No data subfolder yet.
  }
  return copies;
}

function collectFiles(root: string, prefix = ''): Map<string, string> {
  const copies = new Map<string, string>();
  let entries: string[] = [];
  try {
    entries = readdirSync(root);
  } catch {
    return copies; // Not generated yet.
  }
  for (const name of entries) {
    const full = join(root, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(full).isDirectory()) {
      for (const [childRel, content] of collectFiles(full, rel)) copies.set(childRel, content);
    } else {
      copies.set(rel, readFileSync(full, 'utf8'));
    }
  }
  return copies;
}

const expected = expectedCopies();
const current = collectFiles(join(ROOT, TARGET));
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
for (const name of stale) {
  const dest = join(ROOT, TARGET, name);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, expected.get(name) ?? '');
}
for (const name of extra) rmSync(join(ROOT, TARGET, name));
process.stdout.write(
  `Domain copies (${TARGET}): ${stale.length} written, ${extra.length} removed, ${expected.size} in all\n`,
);
