import {
  SUPPORT_APPLE_ENABLED,
  SUPPORT_ENABLED,
  SUPPORT_GOOGLE_ENABLED,
  supportEnabled,
  supportStoreEnabled,
} from './supportFlag';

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

  test('D92: both store switches are off by default', () => {
    expect(SUPPORT_GOOGLE_ENABLED).toBe(false);
    expect(SUPPORT_APPLE_ENABLED).toBe(false);
    expect(supportStoreEnabled('google', false, null)).toBe(false);
    expect(supportStoreEnabled('apple', true, null)).toBe(false);
  });

  test('D92: each store follows its own switch; no store means no support', () => {
    const flags = { google: true, apple: false };
    expect(supportStoreEnabled('google', false, null, flags)).toBe(true);
    expect(supportStoreEnabled('apple', false, null, flags)).toBe(false);
    expect(supportStoreEnabled(null, true, true, flags)).toBe(false);
  });

  test('D92: the store override counts only in development builds', () => {
    expect(supportStoreEnabled('apple', true, true)).toBe(true);
    expect(supportStoreEnabled('apple', false, true)).toBe(false);
    expect(supportStoreEnabled('google', true, false, { google: true, apple: true })).toBe(false);
  });
});
