const {
  APP_BUNDLE,
  APPROVED_BUNDLE,
  bundlesDrafts,
  DEV_BUNDLE,
  DEV_BUNDLE_EMPTY,
  LOCAL_AUTH,
  LOCAL_AUTH_EMPTY,
  ALL_LEVELS,
  ALL_LEVELS_EMPTY,
  DEV_SUPPORT,
  DEV_SUPPORT_EMPTY,
  SUPPORT_PANEL,
  SUPPORT_PANEL_EMPTY,
  bundlesTestCourse,
  bundlesTestPayments,
  guardTestCourse,
} = require('./metro-dev-content');

const OTHER = '/project/src/content/loader.ts';
const context = {
  resolveRequest: (_context, moduleName) => ({
    type: 'sourceFile',
    filePath:
      moduleName === './generated/devBundled'
        ? DEV_BUNDLE
        : moduleName === './localTestAccounts'
          ? LOCAL_AUTH
          : moduleName === './allLevels'
            ? ALL_LEVELS
            : OTHER,
  }),
};
const resolveWith = (channel, mod = './generated/devBundled') =>
  guardTestCourse(() => channel)(context, mod, 'android');

describe('D69, D81: dev-only modules in Metro bundles', () => {
  it('D69, D81: the development channel bundles the test course and local test accounts', () => {
    expect(bundlesTestCourse('development')).toBe(true);
    expect(resolveWith('development', './generated/devBundled')).toEqual({
      type: 'sourceFile',
      filePath: DEV_BUNDLE,
    });
    expect(resolveWith('development', './localTestAccounts')).toEqual({
      type: 'sourceFile',
      filePath: LOCAL_AUTH,
    });
  });

  it.each(['preview', 'production', undefined, '', 'Development'])(
    'D69, D81: channel %p bundles the empty files instead',
    (channel) => {
      expect(bundlesTestCourse(channel)).toBe(false);
      expect(resolveWith(channel, './generated/devBundled')).toEqual({
        type: 'sourceFile',
        filePath: DEV_BUNDLE_EMPTY,
      });
      expect(resolveWith(channel, './localTestAccounts')).toEqual({
        type: 'sourceFile',
        filePath: LOCAL_AUTH_EMPTY,
      });
    },
  );

  it('D95: only the development channel bundles the "Show all levels" switch', () => {
    expect(resolveWith('development', './allLevels')).toEqual({
      type: 'sourceFile',
      filePath: ALL_LEVELS,
    });
    for (const channel of ['preview', 'production', undefined]) {
      expect(resolveWith(channel, './allLevels')).toEqual({
        type: 'sourceFile',
        filePath: ALL_LEVELS_EMPTY,
      });
    }
  });

  const resolveTo = (channel, filePath, buildProfile) =>
    guardTestCourse(
      () => channel,
      () => buildProfile,
    )({ resolveRequest: () => ({ type: 'sourceFile', filePath }) }, './x', 'ios');

  it('D92: only the development channel bundles the dev gallery support panel', () => {
    expect(resolveTo('development', SUPPORT_PANEL).filePath).toBe(SUPPORT_PANEL);
    for (const channel of ['preview', 'production', undefined]) {
      expect(resolveTo(channel, SUPPORT_PANEL).filePath).toBe(SUPPORT_PANEL_EMPTY);
    }
  });

  it('D106: development and preview bundles have the test payment source', () => {
    expect(bundlesTestPayments('development', undefined)).toBe(true);
    expect(bundlesTestPayments('preview', undefined)).toBe(true);
    expect(resolveTo('development', DEV_SUPPORT).filePath).toBe(DEV_SUPPORT);
    expect(resolveTo('preview', DEV_SUPPORT).filePath).toBe(DEV_SUPPORT);
  });

  it('D106: production and store-test bundles never have the test payment source', () => {
    for (const channel of ['production', undefined, '', 'Preview']) {
      expect(bundlesTestPayments(channel, undefined)).toBe(false);
      expect(resolveTo(channel, DEV_SUPPORT).filePath).toBe(DEV_SUPPORT_EMPTY);
    }
    expect(bundlesTestPayments('preview', 'store-test')).toBe(false);
    expect(resolveTo('preview', DEV_SUPPORT, 'store-test').filePath).toBe(DEV_SUPPORT_EMPTY);
    expect(resolveTo('production', DEV_SUPPORT, 'store-test').filePath).toBe(DEV_SUPPORT_EMPTY);
  });

  it('D69: every other module resolves as usual', () => {
    const resolve = guardTestCourse(() => 'production');
    expect(resolve(context, './schema', 'ios')).toEqual({ type: 'sourceFile', filePath: OTHER });
  });

  it('D69, D81: differing drive-letter or path casing still swaps on Windows', () => {
    const flipped = DEV_BUNDLE.toUpperCase();
    const casedContext = {
      resolveRequest: () => ({ type: 'sourceFile', filePath: flipped }),
    };
    const orig = Object.getOwnPropertyDescriptor(process, 'platform');
    Object.defineProperty(process, 'platform', { value: 'win32', configurable: true });
    try {
      expect(
        guardTestCourse(() => 'production')(casedContext, './generated/devBundled', 'android'),
      ).toEqual({
        type: 'sourceFile',
        filePath: DEV_BUNDLE_EMPTY,
      });
    } finally {
      if (orig) Object.defineProperty(process, 'platform', orig);
    }
  });
});

describe('audit issue 12: no draft text in a store bundle', () => {
  const resolveIndex = (channel) =>
    guardTestCourse(() => channel)(
      { resolveRequest: () => ({ type: 'sourceFile', filePath: APP_BUNDLE }) },
      './generated/bundled',
      'android',
    );

  it.each(['production', undefined, '', 'Preview'])(
    'R23: channel %p bundles the approved-only lesson index',
    (channel) => {
      expect(bundlesDrafts(channel)).toBe(false);
      expect(resolveIndex(channel)).toEqual({ type: 'sourceFile', filePath: APPROVED_BUNDLE });
    },
  );

  it.each(['development', 'preview'])('D27: channel %p keeps every lesson', (channel) => {
    expect(bundlesDrafts(channel)).toBe(true);
    expect(resolveIndex(channel)).toEqual({ type: 'sourceFile', filePath: APP_BUNDLE });
  });
});
