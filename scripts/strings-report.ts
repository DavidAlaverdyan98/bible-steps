import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { LANGUAGES, type Lang } from '../src/domain/languages.ts';
import { LAMP_STYLES } from '../src/ui/hero/lampStyles';
import { jsonPaths, parseJsonText, readJsonFiles, ROOT } from './content-files';
import { earlierReview, reviewMarkdown, reviewRows, type ReviewRow } from './ruReview';
import { changedSince, earlierStatuses, flatten, pushStrings, reportMarkdown } from './strings';

// npm run strings:report [-- <git ref>] — rewrites two review files:
// - docs/progress/hy-review.md: every Armenian UI string new or changed since the ref (default: the
//   end of Step 1), grouped by screen;
// - docs/progress/ru-review.md (D99): every Russian text, UI strings and course, level and lamp
//   names, next to the English and Armenian.

const baseRef = process.argv[2] ?? 'step-1-done';
const LOCALES = 'src/i18n/locales';
const HY_OUT = join(ROOT, 'docs/progress/hy-review.md');
const RU_OUT = join(ROOT, 'docs/progress/ru-review.md');

const now = (lang: Lang) => ({
  ...flatten(parseJsonText(readFileSync(join(ROOT, LOCALES, `${lang}.json`), 'utf8'))),
  ...pushStrings(lang),
});
const before = flatten(
  parseJsonText(
    execFileSync('git', ['show', `${baseRef}:${LOCALES}/hy.json`], { cwd: ROOT, encoding: 'utf8' }),
  ),
);

const rows = changedSince(before, now('hy'), now('en'));
const earlier = earlierStatuses(existsSync(HY_OUT) ? readFileSync(HY_OUT, 'utf8') : '');
writeFileSync(HY_OUT, reportMarkdown(rows, earlier, baseRef));
process.stdout.write(`Wrote docs/progress/hy-review.md: ${rows.length} strings since ${baseRef}\n`);

// Course and level names: every localized text in course.json (the test course is never shipped).
type Localized = Record<Lang, string>;
const isLocalized = (v: unknown): v is Localized =>
  typeof v === 'object' && v !== null && LANGUAGES.every((l) => l in v);
function localizedRows(value: unknown, key: string): ReviewRow[] {
  if (isLocalized(value)) return [{ key, en: value.en, hy: value.hy, ru: value.ru }];
  if (Array.isArray(value)) return value.flatMap((v, i) => localizedRows(v, `${key}.${i + 1}`));
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([k, v]) => localizedRows(v, `${key}.${k}`));
  }
  return [];
}
const courseFiles = readJsonFiles(
  jsonPaths('content/courses').filter((p) => /\/course\.json$/.test(p) && !p.includes('test-course')),
).files;
const courseSections = courseFiles.map((file) => ({
  title: `Course: ${file.path.split('/')[2] ?? file.path}`,
  rows: localizedRows(file.data, file.path.split('/')[2] ?? 'course'),
}));
const lampSection = {
  title: 'Lamp styles (support screens)',
  rows: LAMP_STYLES.map((s) => ({ key: `lamp.${s.id}`, ...s.name })),
};

const ui = reviewRows(now('en'), now('hy'), now('ru'));
const earlierRu = earlierReview(existsSync(RU_OUT) ? readFileSync(RU_OUT, 'utf8') : '');
writeFileSync(RU_OUT, reviewMarkdown(ui, [...courseSections, lampSection], earlierRu));
process.stdout.write(`Wrote docs/progress/ru-review.md: ${ui.length} UI strings and course names\n`);
