// D69: keeps the test course out of every bundle except the development channel's.
// metro.config.js uses this; scripts/metro-dev-content.test.js checks it.
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DEV_BUNDLE = path.join(ROOT, 'src/content/generated/devBundled.ts');
const DEV_BUNDLE_EMPTY = path.join(ROOT, 'src/content/generated/devBundled.empty.ts');

/** Only an explicit "development" channel bundles the test course; unset means production (D30). */
function bundlesTestCourse(channel) {
  return channel === 'development';
}

/**
 * Wraps Metro's resolver: when a module resolves to devBundled.ts and the channel is not
 * development, the empty twin is bundled instead. `readChannel` is read on every request.
 */
function guardTestCourse(readChannel) {
  return (context, moduleName, platform) => {
    const resolution = context.resolveRequest(context, moduleName, platform);
    if (
      resolution.type === 'sourceFile' &&
      path.resolve(resolution.filePath) === DEV_BUNDLE &&
      !bundlesTestCourse(readChannel())
    ) {
      return { type: 'sourceFile', filePath: DEV_BUNDLE_EMPTY };
    }
    return resolution;
  };
}

module.exports = { DEV_BUNDLE, DEV_BUNDLE_EMPTY, bundlesTestCourse, guardTestCourse };
