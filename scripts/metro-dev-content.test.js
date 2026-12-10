const {
  DEV_BUNDLE,
  DEV_BUNDLE_EMPTY,
  bundlesTestCourse,
  guardTestCourse,
} = require('./metro-dev-content');

const OTHER = '/project/src/content/loader.ts';
const context = {
  resolveRequest: (_context, moduleName) => ({
    type: 'sourceFile',
    filePath: moduleName === './generated/devBundled' ? DEV_BUNDLE : OTHER,
  }),
};
const resolveWith = (channel) =>
  guardTestCourse(() => channel)(context, './generated/devBundled', 'android');

describe('D69: the test course in Metro bundles', () => {
  it('D69: the development channel bundles the test course', () => {
    expect(bundlesTestCourse('development')).toBe(true);
    expect(resolveWith('development')).toEqual({ type: 'sourceFile', filePath: DEV_BUNDLE });
  });

  it.each(['preview', 'production', undefined, '', 'Development'])(
    'D69: channel %p bundles the empty file instead',
    (channel) => {
      expect(bundlesTestCourse(channel)).toBe(false);
      expect(resolveWith(channel)).toEqual({ type: 'sourceFile', filePath: DEV_BUNDLE_EMPTY });
    },
  );

  it('D69: every other module resolves as usual', () => {
    const resolve = guardTestCourse(() => 'production');
    expect(resolve(context, './schema', 'ios')).toEqual({ type: 'sourceFile', filePath: OTHER });
  });
});
