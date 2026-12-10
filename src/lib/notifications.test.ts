import { reminderTapTarget } from './notifications';

describe('reminder taps', () => {
  it('R21: a tapped reminder opens Home', () => {
    expect(reminderTapTarget('/me')).toBe('/');
    expect(reminderTapTarget('/courses')).toBe('/');
    expect(reminderTapTarget('/course/simple-bible')).toBe('/');
  });

  it('R21: on Home, or in a lesson, Practice, onboarding or sign-up, it stays (nothing is lost)', () => {
    for (const path of ['/', '/lesson/sb-1-01', '/practice', '/onboarding/goal', '/sign-up']) {
      expect(reminderTapTarget(path)).toBeNull();
    }
  });
});
