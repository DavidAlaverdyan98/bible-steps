import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';

import { PEOPLE_PATH } from '../src/content/people';
import { parseJsonText, ROOT } from './content-files';
import { checkPeopleImport, checkZipEntries, PEOPLE_COURSE_DIR } from './peopleImport';

// npm run people:import -- <path to people-lessons-N.zip>
// D98: brings in a People of the Bible zip. Each zip holds everything so far, so the import
// replaces content/courses/bible-people and content/people.json as a whole, then runs
// bundle:content and validate:content. The zip is checked first; on any problem nothing changes.
// Lesson text is copied byte for byte, never edited. The zip itself is left where it is.

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

const zip = process.argv[2];
if (!zip) fail('Usage: npm run people:import -- <path to the zip>');
const zipPath = resolve(zip);
if (!existsSync(zipPath)) fail(`No such file: ${zipPath}`);

// Windows 10+ ships bsdtar, which reads zip files; elsewhere use unzip.
const out = mkdtempSync(join(tmpdir(), 'people-import-'));
const extract =
  process.platform === 'win32'
    ? spawnSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), [
        '-xf',
        zipPath,
        '-C',
        out,
      ])
    : spawnSync('unzip', ['-q', zipPath, '-d', out]);
if (extract.status !== 0) fail(`Could not unzip ${zipPath}: ${String(extract.stderr)}`);

try {
  // Every entry, as a project-relative path; links are refused.
  const entries: string[] = [];
  const walk = (dir: string) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, d.name);
      const rel = relative(out, full).split('\\').join('/');
      if (d.isSymbolicLink()) fail(`${rel}: links are not allowed in the zip`);
      entries.push(rel);
      if (d.isDirectory()) walk(full);
    }
  };
  walk(out);
  const entryErrors = checkZipEntries(entries);
  if (entryErrors.length > 0) fail(['The zip was not imported:', ...entryErrors].join('\n'));

  const read = (rel: string): unknown => parseJsonText(readFileSync(join(out, rel), 'utf8'));
  const lessonFiles = entries
    .filter((e) => e.startsWith(`${PEOPLE_COURSE_DIR}/`) && e.endsWith('.json'))
    .map((path) => ({ path, data: read(path) }));
  const people = read('people.json');
  const errors = checkPeopleImport(people, lessonFiles);
  if (errors.length > 0) fail(['The zip was not imported:', ...errors].join('\n'));

  rmSync(join(ROOT, PEOPLE_COURSE_DIR), { recursive: true, force: true });
  cpSync(join(out, PEOPLE_COURSE_DIR), join(ROOT, PEOPLE_COURSE_DIR), { recursive: true });
  writeFileSync(join(ROOT, PEOPLE_PATH), readFileSync(join(out, 'people.json')));

  const lessons = lessonFiles.filter((f) => !f.path.endsWith('/course.json'));
  const withLessons = (people as { people: { lessons: string[] }[] }).people.filter(
    (p) => p.lessons.length > 0,
  ).length;
  process.stdout.write(
    `Imported ${lessons.length} lesson files. People with lessons: ${withLessons}.\n`,
  );
} finally {
  rmSync(out, { recursive: true, force: true });
}

for (const script of ['bundle:content', 'validate:content']) {
  const run = spawnSync(`npm run ${script}`, { cwd: ROOT, stdio: 'inherit', shell: true });
  if (run.status !== 0) fail(`${script} failed; see above. Fix the zip and import it again.`);
}
process.stdout.write(
  'Done. Next: npm run packs:upload -- --target local to try it on the local Supabase.\n',
);
