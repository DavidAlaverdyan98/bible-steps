import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { filesForChannel, isTestCourseFile, showsTestCourse } from '../src/content/devOnly';
import { BUNDLE_PATH, DEV_BUNDLE_PATH, jsonPaths, renderBundle, ROOT } from './content-files';
import { bundlesTestCourse } from './metro-dev-content';
import { testCourseLeaks } from './test-course';

const TEST = 'content/courses/test-course/course.json';
const REAL = 'content/courses/simple-bible/course.json';

describe('D69: the test course stays on the development channel', () => {
  it('D69: only development shows it', () => {
    expect(showsTestCourse('development')).toBe(true);
    expect(showsTestCourse('preview')).toBe(false);
    expect(showsTestCourse('production')).toBe(false);
  });

  it('D69: other channels never see its files', () => {
    const files = [{ path: TEST }, { path: REAL }];
    expect(filesForChannel(files, 'development')).toEqual(files);
    expect(filesForChannel(files, 'preview')).toEqual([{ path: REAL }]);
    expect(filesForChannel(files, 'production')).toEqual([{ path: REAL }]);
    expect(isTestCourseFile('content/courses/test-course-2/course.json')).toBe(false);
  });

  it('D69: the app bundle never imports it; its own bundle holds only it', () => {
    const paths = [TEST, 'content/courses/test-course/en/level-1/tst-1-01.json', REAL];
    expect(renderBundle(paths)).not.toContain('test-course');
    expect(renderBundle(paths, 'test-course')).not.toContain('simple-bible');
    expect(renderBundle(paths, 'test-course')).toContain('tst_1_01');
  });

  it('D69: the committed bundles are up to date (run npm run bundle:content)', () => {
    const read = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
    expect(read(DEV_BUNDLE_PATH)).toBe(renderBundle(jsonPaths('content/courses'), 'test-course'));
  });

  it('D69: no leak on any channel today', () => {
    const appBundle = readFileSync(join(ROOT, BUNDLE_PATH), 'utf8');
    for (const channel of ['development', 'preview', 'production'] as const) {
      expect(testCourseLeaks(channel, appBundle, bundlesTestCourse)).toEqual([]);
    }
  });

  it('D69: a leak through the app bundle or Metro is reported', () => {
    expect(testCourseLeaks('preview', `import x from '../../../${TEST}';`, () => false)).toEqual([
      'src/content/generated/bundled.ts: imports the test course (run npm run bundle:content) (D69)',
    ]);
    expect(testCourseLeaks('production', '', () => true)).toEqual([
      'metro.config.js: would bundle the test course on the production channel (D69)',
    ]);
    expect(testCourseLeaks('development', '', () => true)).toEqual([]);
  });
});
