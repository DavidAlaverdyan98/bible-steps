import { SUPPORT_ENABLED, supportEnabled } from './supportFlag';

describe('support flag (D92)', () => {
  test('D92: support is off by default', () => {
    expect(SUPPORT_ENABLED).toBe(false);
    expect(supportEnabled(false, null)).toBe(false);
    expect(supportEnabled(true, null)).toBe(false);
  });

  test('D92: the dev override counts only in development builds', () => {
    expect(supportEnabled(true, true)).toBe(true);
    expect(supportEnabled(false, true)).toBe(false);
    expect(supportEnabled(true, false, true)).toBe(false);
  });
});
