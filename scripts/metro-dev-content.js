// D69, D81, D95, D92: keeps the test course, dev-only local test accounts, the "Show all levels"
// switch and the dev gallery's support panel out of every bundle except the development channel's.
// D106: the test payment source is also bundled on the preview channel, except in store-test builds
// (EXPO_PUBLIC_BUILD_PROFILE=store-test); never on production. metro.config.js uses this;
// scripts/metro-dev-content.test.js checks it.
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DEV_BUNDLE = path.join(ROOT, 'src/content/generated/devBundled.ts');
const DEV_BUNDLE_EMPTY = path.join(ROOT, 'src/content/generated/devBundled.empty.ts');
const LOCAL_AUTH = path.join(ROOT, 'src/features/account/localTestAccounts.ts');
const LOCAL_AUTH_EMPTY = path.join(ROOT, 'src/features/account/localTestAccounts.empty.ts');
const ALL_LEVELS = path.join(ROOT, 'src/features/dev/allLevels.tsx');
const ALL_LEVELS_EMPTY = path.join(ROOT, 'src/features/dev/allLevels.empty.tsx');
// D92: the only two app files that import the test payment source (fakeSupportSource.ts).
// D106: devSupport.ts also goes into preview bundles (bundlesTestPayments); the panel never does.
const DEV_SUPPORT = path.join(ROOT, 'src/features/support/devSupport.ts');
const DEV_SUPPORT_EMPTY = path.join(ROOT, 'src/features/support/devSupport.empty.ts');
const SUPPORT_PANEL = path.join(ROOT, 'src/features/dev/SupportDevPanel.tsx');
const SUPPORT_PANEL_EMPTY = path.join(ROOT, 'src/features/dev/SupportDevPanel.empty.tsx');

// Audit issue 12: the production channel bundles only approved lessons (no draft text in a store
// build). Preview builds keep every lesson: their testers review drafts (D27, D102).
const APP_BUNDLE = path.join(ROOT, 'src/content/generated/bundled.ts');
const APPROVED_BUNDLE = path.join(ROOT, 'src/content/generated/bundledApproved.ts');

const DEV_ONLY_SWAPS = [
  [DEV_BUNDLE, DEV_BUNDLE_EMPTY],
  [LOCAL_AUTH, LOCAL_AUTH_EMPTY],
  [ALL_LEVELS, ALL_LEVELS_EMPTY],
  [SUPPORT_PANEL, SUPPORT_PANEL_EMPTY],
];

const STORE_TEST_PROFILE = 'store-test';

function samePath(a, b) {
  const ra = path.resolve(a);
  const rb = path.resolve(b);
  return process.platform === 'win32' ? ra.toLowerCase() === rb.toLowerCase() : ra === rb;
}

/** Only an explicit "development" channel bundles dev-only modules; unset means production (D30). */
function bundlesTestCourse(channel) {
  return channel === 'development';
}

/** Only an explicit "development" or "preview" channel bundles draft lessons; unset is production. */
function bundlesDrafts(channel) {
  return channel === 'development' || channel === 'preview';
}

/**
 * D106: the test payment source is bundled on the development channel, and on the preview channel
 * unless this is a store-test build. Production (and unset, D30) never has it. At run time the app
 * also checks the installed build's own update channel (src/config/supportFlag.ts).
 */
function bundlesTestPayments(channel, buildProfile) {
  return (
    channel === 'development' || (channel === 'preview' && buildProfile !== STORE_TEST_PROFILE)
  );
}

/**
 * Wraps Metro's resolver: when a module resolves to a dev-only file and the channel is not
 * development, its empty twin is bundled instead. `readChannel` and `readBuildProfile`
 * (EXPO_PUBLIC_BUILD_PROFILE) are read on every request.
 */
function guardTestCourse(readChannel, readBuildProfile = () => undefined) {
  return (context, moduleName, platform) => {
    const resolution = context.resolveRequest(context, moduleName, platform);
    if (
      resolution.type === 'sourceFile' &&
      !bundlesDrafts(readChannel()) &&
      samePath(resolution.filePath, APP_BUNDLE)
    ) {
      return { type: 'sourceFile', filePath: APPROVED_BUNDLE };
    }
    if (
      resolution.type === 'sourceFile' &&
      !bundlesTestPayments(readChannel(), readBuildProfile()) &&
      samePath(resolution.filePath, DEV_SUPPORT)
    ) {
      return { type: 'sourceFile', filePath: DEV_SUPPORT_EMPTY };
    }
    if (resolution.type === 'sourceFile' && !bundlesTestCourse(readChannel())) {
      for (const [devFile, emptyFile] of DEV_ONLY_SWAPS) {
        if (samePath(resolution.filePath, devFile)) {
          return { type: 'sourceFile', filePath: emptyFile };
        }
      }
    }
    return resolution;
  };
}

module.exports = {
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
  DEV_ONLY_SWAPS,
  APP_BUNDLE,
  APPROVED_BUNDLE,
  bundlesDrafts,
  bundlesTestCourse,
  bundlesTestPayments,
  guardTestCourse,
};
