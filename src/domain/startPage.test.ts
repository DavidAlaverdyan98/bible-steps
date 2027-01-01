import { startCourseToAdd } from './startPage.ts';

describe('startCourseToAdd', () => {
  it('D106: a new guest or a new account starts on the first catalog course', () => {
    expect(startCourseToAdd(['simple-bible', 'deeper-bible'], [])).toBe('simple-bible');
  });

  it('D106: courses already added (an existing account, an earlier install) are kept as they are', () => {
    expect(
      startCourseToAdd(['simple-bible', 'deeper-bible'], [{ courseId: 'deeper-bible' }]),
    ).toBeNull();
  });

  it('D106: an empty catalog adds nothing', () => {
    expect(startCourseToAdd([], [])).toBeNull();
  });
});
