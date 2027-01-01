import { redirectSystemPath } from '@/app/+native-intent';

import { isOldCoursePage } from './oldLinks';

describe('old course page links', () => {
  it('D106: links to the removed course page open Home', () => {
    for (const path of [
      '/course/simple-bible',
      'course/deeper-bible',
      '/course/simple-bible/',
      '/course/simple-bible?x=1',
      'biblesteps://course/simple-bible',
    ]) {
      expect(isOldCoursePage(path)).toBe(true);
      expect(redirectSystemPath({ path, initial: true })).toBe('/');
    }
  });

  it('D106: other links go through unchanged', () => {
    for (const path of ['/', '/courses', '/lesson/sb-1-01', '/course', '/course/a/b']) {
      expect(isOldCoursePage(path)).toBe(false);
      expect(redirectSystemPath({ path, initial: false })).toBe(path);
    }
  });
});
