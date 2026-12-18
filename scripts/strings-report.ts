import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { parseJsonText, ROOT } from './content-files';
import { changedSince, earlierStatuses, flatten, pushStrings, reportMarkdown } from './strings';

// npm run strings:report [-- <git ref>] — rewrites docs/progress/hy-review.md with every Armenian
// UI string new or changed since the ref (default: the end of Step 1), grouped by screen.

const baseRef = process.argv[2] ?? 'step-1-done';
const LOCALES = 'src/i18n/locales';
const OUT = join(ROOT, 'docs/progress/hy-review.md');

const now = (lang: 'hy' | 'en') => ({
  ...flatten(parseJsonText(readFileSync(join(ROOT, LOCALES, `${lang}.json`), 'utf8'))),
  ...pushStrings(lang),
});
const before = flatten(
  parseJsonText(
    execFileSync('git', ['show', `${baseRef}:${LOCALES}/hy.json`], { cwd: ROOT, encoding: 'utf8' }),
  ),
);

const rows = changedSince(before, now('hy'), now('en'));
const earlier = earlierStatuses(existsSync(OUT) ? readFileSync(OUT, 'utf8') : '');
writeFileSync(OUT, reportMarkdown(rows, earlier, baseRef));
process.stdout.write(`Wrote docs/progress/hy-review.md: ${rows.length} strings since ${baseRef}\n`);
