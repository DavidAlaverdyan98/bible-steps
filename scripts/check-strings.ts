import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { LANGUAGES, type Lang } from '../src/domain/languages.ts';
import { parseJsonText, ROOT } from './content-files';
import { checkStrings, flatten, pushStrings, type Strings } from './strings';

// npm run check:strings — lists every UI string missing or wrong in any app language (Task 3.8,
// D99). Exit 1 on any: a store build never shows a missing text or mixed languages.

const read = (lang: Lang): Strings => ({
  ...flatten(parseJsonText(readFileSync(join(ROOT, `src/i18n/locales/${lang}.json`), 'utf8'))),
  ...pushStrings(lang),
});

const all = Object.fromEntries(LANGUAGES.map((lang) => [lang, read(lang)]));
const en = read('en');
const issues = checkStrings({ ...all, en });
for (const line of issues) process.stderr.write(`${line}\n`);
process.stdout.write(
  `UI strings (${LANGUAGES.join(', ')}): ${Object.keys(en).length} keys, ${issues.length} issues\n`,
);
process.exit(issues.length > 0 ? 1 : 0);
