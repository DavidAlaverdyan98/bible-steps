import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { LessonSchema } from '../src/content/schema';
import { needsHeroesSubscription } from '../src/domain/heroAccess.ts';
import {
  APPROVED_BUNDLE_PATH,
  approvedOnDisk,
  BUNDLE_PATH,
  DEV_BUNDLE_PATH,
  isBundledLesson,
  jsonPaths,
  readJsonFiles,
  renderBundle,
  ROOT,
} from './content-files';

/** D108: catch stale generated imports, even if the lesson has since been approved. */
export function heroReleaseProblems(): string[] {
  const paths = jsonPaths('content/courses');
  const problems: string[] = [];
  for (const [file, kind] of [
    [BUNDLE_PATH, 'app'],
    [APPROVED_BUNDLE_PATH, 'approved'],
    [DEV_BUNDLE_PATH, 'test-course'],
  ] as const) {
    const actual = readFileSync(join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
    if (actual !== renderBundle(paths, kind, approvedOnDisk)) {
      problems.push(`${file} is stale. Run npm run bundle:content.`);
    }
  }
  const heroes = readJsonFiles(
    paths.filter(
      (p) => p.startsWith('content/courses/bible-people/') && !p.endsWith('/course.json'),
    ),
  );
  for (const { path, data } of heroes.files) {
    const lesson = LessonSchema.safeParse(data);
    if (!lesson.success || isBundledLesson(path) === needsHeroesSubscription(lesson.data)) {
      problems.push(`${path} does not match its expected access (D108).`);
    }
  }
  return [...problems, ...heroes.errors];
}

/** The outline legitimately lists every lesson ID. Exercise IDs identify the actual bodies. */
export function paidExerciseIds(): Set<string> {
  const files = readJsonFiles(
    jsonPaths('content/courses/bible-people').filter((p) => !p.endsWith('/course.json')),
  );
  if (files.errors.length) throw new Error(files.errors.join('\n'));
  const ids = new Set<string>();
  for (const { data } of files.files) {
    const lesson = LessonSchema.parse(data);
    if (needsHeroesSubscription(lesson)) {
      for (const exercise of lesson.exercises) ids.add(exercise.id);
    }
  }
  return ids;
}

export function containsPaidExercise(text: string, paidIds: ReadonlySet<string>): boolean {
  return text.match(/pp-\d+-\d+-e\d+/g)?.some((id) => paidIds.has(id)) ?? false;
}
