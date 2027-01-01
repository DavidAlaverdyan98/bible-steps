import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { z } from 'zod';

import { isTestCourseFile } from '../src/content/devOnly';
import { formatIssue, validateContent } from '../src/content/rules';
import { CourseSchema, LessonSchema, type Course, type Lesson } from '../src/content/schema';
import type { CatalogTarget } from './catalog';
import { jsonPaths, readJsonFiles, ROOT } from './content-files';
import { buildPacks, type BuiltPacks } from './packs';

// npm run packs:build -- --target local|dev|prod
// Builds the lesson packs (levels 2+) and their manifest into dist/packs/<target>/ (R22, D27).
// `prod` keeps approved lessons only. packs:upload builds them the same way before uploading.

export const OUT_DIR = 'dist/packs';

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

export const TargetSchema = z.enum(['local', 'dev', 'prod']);

export function targetFromArgs(usage: string): CatalogTarget {
  const arg = process.argv[process.argv.indexOf('--target') + 1];
  const parsed = TargetSchema.safeParse(process.argv.includes('--target') ? arg : '');
  if (!parsed.success) fail(usage);
  return parsed.data;
}

/** The lessons as the target's channel sees them, checked like validate:content (D27). */
export function contentFor(target: CatalogTarget): { lessons: Lesson[]; courses: Course[] } {
  const channel = target === 'prod' ? 'production' : 'development';
  // D69: never the test course, on any target: preview builds read the dev project's packs too.
  const read = readJsonFiles(jsonPaths('content/courses'));
  const content = { ...read, files: read.files.filter((f) => !isTestCourseFile(f.path)) };
  const locales = readJsonFiles(jsonPaths('src/i18n/locales'));
  const errors = [
    ...content.errors,
    ...validateContent({ files: content.files, locales: locales.files, channel })
      .filter((i) => i.level === 'error')
      .map(formatIssue),
  ];
  if (errors.length > 0)
    fail(`${errors.join('\n')}\nFix the content first (npm run validate:content).`);
  const isCourse = (path: string) => path.endsWith('/course.json');
  return {
    lessons: content.files.filter((f) => !isCourse(f.path)).map((f) => LessonSchema.parse(f.data)),
    courses: content.files.filter((f) => isCourse(f.path)).map((f) => CourseSchema.parse(f.data)),
  };
}

/** Builds the packs and writes them under dist/packs/<target>/; returns what was written. */
export function writePacks(target: CatalogTarget): BuiltPacks {
  const { lessons, courses } = contentFor(target);
  const built = buildPacks(lessons, courses, target);
  const out = join(ROOT, OUT_DIR, target);
  rmSync(out, { recursive: true, force: true });
  for (const f of [...built.files, built.manifest, ...built.premium.files, built.premium.manifest]) {
    const path = join(out, f.path);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, f.text, 'utf8');
  }
  return built;
}

if (require.main === module) {
  const target = targetFromArgs('Usage: npm run packs:build -- --target local|dev|prod');
  const built = writePacks(target);
  for (const f of [...built.files, ...built.premium.files]) process.stdout.write(`  ${f.path}\n`);
  process.stdout.write(
    `${built.files.length} public and ${built.premium.files.length} private packs with separate manifests written to ${OUT_DIR}/${target}/\n`,
  );
}
