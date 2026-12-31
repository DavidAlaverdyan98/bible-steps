import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  APPROVED_BUNDLE_PATH,
  approvedOnDisk,
  BUNDLE_PATH,
  jsonPaths,
  parseJsonText,
  renderBundle,
  ROOT,
} from '../../scripts/content-files';

describe('bundled level-1 index', () => {
  it('R22: the committed file is up to date (run npm run bundle:content)', () => {
    const committed = readFileSync(join(ROOT, BUNDLE_PATH), 'utf8').replace(/\r\n/g, '\n');
    expect(committed).toBe(renderBundle(jsonPaths('content/courses')));
  });

  it('R23: the committed approved-only index is up to date (run npm run bundle:content)', () => {
    const committed = readFileSync(join(ROOT, APPROVED_BUNDLE_PATH), 'utf8').replace(/\r\n/g, '\n');
    expect(committed).toBe(renderBundle(jsonPaths('content/courses'), 'approved', approvedOnDisk));
  });

  it('R23: the approved-only index keeps every course and only approved level-1 lessons', () => {
    const paths = [
      'content/courses/a/course.json',
      'content/courses/a/en/level-1/a-1-01.json',
      'content/courses/a/hy/level-1/a-1-01.json',
    ];
    const source = renderBundle(paths, 'approved', (p) => p.includes('/en/'));
    expect(source).toContain('_a_course');
    expect(source).toContain('a_en_level_1_a_1_01');
    expect(source).not.toContain('a_hy_level_1_a_1_01');
  });

  it('R22: lists every course.json and only level-1 lessons', () => {
    const source = renderBundle([
      'content/courses/a/course.json',
      'content/courses/a/en/level-1/a-1-01.json',
      'content/courses/a/en/level-2/a-2-01.json',
    ]);
    expect(source).toContain("import _a_course from '../../../content/courses/a/course.json';");
    expect(source).toContain('a_en_level_1_a_1_01');
    expect(source).not.toContain('level-2');
  });
});

describe('parseJsonText', () => {
  it('ignores a byte-order mark from Windows Notepad', () => {
    expect(parseJsonText('\uFEFF{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonText('{"a":1}')).toEqual({ a: 1 });
  });
});
