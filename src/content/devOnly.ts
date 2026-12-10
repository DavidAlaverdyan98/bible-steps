import type { ContentChannel } from '@/config/parseEnv';

/**
 * D69: a made-up course for testing two courses on a phone. It exists only on the development
 * channel: never in a preview or store build, never in the production catalog or packs.
 */
export const TEST_COURSE_ID = 'test-course';

/** Where its files live, from the project root. */
export const TEST_COURSE_DIR = `content/courses/${TEST_COURSE_ID}/`;

/** D69: only the development channel may show the test course. */
export function showsTestCourse(channel: ContentChannel): boolean {
  return channel === 'development';
}

/** D69: whether a content file (project-relative path) belongs to the test course. */
export function isTestCourseFile(path: string): boolean {
  return path.startsWith(TEST_COURSE_DIR);
}

/** D69: the content files a channel may see: the test course only on development. */
export function filesForChannel<T extends { path: string }>(files: T[], channel: ContentChannel): T[] {
  return showsTestCourse(channel) ? files : files.filter((f) => !isTestCourseFile(f.path));
}
