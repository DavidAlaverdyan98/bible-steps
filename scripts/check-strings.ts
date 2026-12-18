import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parseJsonText, ROOT } from './content-files';
import { checkStrings, flatten, pushStrings } from './strings';

// npm run check:strings — lists every UI string missing or wrong in hy or en (Task 3.8). Exit 1 on any.

const read = (lang: 'en' | 'hy') => ({
  ...flatten(parseJsonText(readFileSync(join(ROOT, `src/i18n/locales/${lang}.json`), 'utf8'))),
  ...pushStrings(lang),
});

const en = read('en');
const issues = checkStrings(en, read('hy'));
for (const line of issues) process.stderr.write(`${line}\n`);
process.stdout.write(`UI strings: ${Object.keys(en).length} keys, ${issues.length} issues\n`);
process.exit(issues.length > 0 ? 1 : 0);
