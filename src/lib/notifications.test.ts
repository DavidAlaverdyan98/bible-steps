import { reminderTapTarget, tapTarget } from './notifications';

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

describe('notification taps', () => {
  const id = '3b2c7a8e-0000-4000-8000-000000000001';

  it('R21: a reminder leads Home', () => {
    expect(tapTarget({ kind: 'reminder' }, '/me')).toEqual({ to: 'home' });
    expect(tapTarget({ kind: 'reminder' }, '/')).toBeNull();
  });

  it('R40: a challenge notification opens that challenge', () => {
    expect(tapTarget({ kind: 'challenge', challengeId: id }, '/')).toEqual({
      to: 'challenge',
      id,
    });
    expect(tapTarget({ kind: 'challenge', challengeId: id }, `/challenge/${id}`)).toBeNull();
  });

  it('R40: never while a lesson, Practice, onboarding or sign-up is open', () => {
    for (const path of ['/lesson/sb-1-01', '/practice', '/onboarding/goal', '/sign-up']) {
      expect(tapTarget({ kind: 'challenge', challengeId: id }, path)).toBeNull();
    }
  });

  it('R40: unknown or malformed data does nothing', () => {
    for (const data of [
      null,
      'challenge',
      {},
      { kind: 'other' },
      { kind: 'challenge' },
      { kind: 'challenge', challengeId: '../me' },
      { kind: 'challenge', challengeId: 42 },
    ]) {
      expect(tapTarget(data, '/me')).toBeNull();
    }
  });
});
