import {
  SUPPORT_APPLE_ENABLED,
  SUPPORT_GOOGLE_ENABLED,
  supportEnabled,
  supportStoreEnabled,
  testPaymentsOn,
} from './supportFlag';

describe('support settings (D92)', () => {
  test('D92: support is on in every build; only a development build can turn it off', () => {
    expect(supportEnabled(false, null)).toBe(true);
    expect(supportEnabled(true, null)).toBe(true);
    expect(supportEnabled(true, false)).toBe(false);
    expect(supportEnabled(false, false)).toBe(true);
  });

  test('D92: both stores are on for the first release', () => {
    expect(SUPPORT_GOOGLE_ENABLED).toBe(true);
    expect(SUPPORT_APPLE_ENABLED).toBe(true);
  });

  test('D92: release builds follow each store its own setting; no store means no support', () => {
    const flags = { google: true, apple: false };
    expect(supportStoreEnabled('google', false, null, flags)).toBe(true);
    expect(supportStoreEnabled('apple', false, null, flags)).toBe(false);
    expect(supportStoreEnabled(null, true, true, flags)).toBe(false);
    expect(supportStoreEnabled(null, false, null)).toBe(false);
  });

  test('D92: a release build ignores the dev switch', () => {
    const off = { google: false, apple: false };
    expect(supportStoreEnabled('apple', false, true, off)).toBe(false);
    expect(supportStoreEnabled('google', false, false, { google: true, apple: true })).toBe(true);
  });

  test('D92: development builds are on by default; the dev switch can turn the store off', () => {
    const off = { google: false, apple: false };
    expect(supportStoreEnabled('google', true, null, off)).toBe(true);
    expect(supportStoreEnabled('apple', true, false)).toBe(false);
    expect(supportStoreEnabled('apple', true, true, off)).toBe(true);
  });
});

describe('test payments (D106)', () => {
  const release = {
    isDev: false,
    devFakeStore: true,
    hasTestSource: true,
    buildChannel: 'preview',
    storeTest: false,
  };

  test('D106: preview builds pay with the test source, whatever the dev switch says', () => {
    expect(testPaymentsOn(release)).toBe(true);
    expect(testPaymentsOn({ ...release, devFakeStore: false })).toBe(true);
  });

  test('D106: store-test and production builds always use real payments', () => {
    for (const buildChannel of ['production', 'store-test', null, '']) {
      expect(testPaymentsOn({ ...release, buildChannel })).toBe(false);
    }
    expect(testPaymentsOn({ ...release, storeTest: true })).toBe(false);
  });

  test('D106: a bundle without the test source never pretends to have it', () => {
    expect(testPaymentsOn({ ...release, hasTestSource: false })).toBe(false);
    expect(testPaymentsOn({ ...release, isDev: true, hasTestSource: false })).toBe(false);
  });

  test('D92: development builds follow the dev gallery switch', () => {
    const dev = { ...release, isDev: true, buildChannel: null };
    expect(testPaymentsOn(dev)).toBe(true);
    expect(testPaymentsOn({ ...dev, devFakeStore: false })).toBe(false);
  });
});
