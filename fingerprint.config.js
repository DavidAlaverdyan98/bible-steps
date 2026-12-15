// The runtime version is a fingerprint of the native side of the app (D72). This is the default
// "balanced" preset plus PackageJsonScriptsAll: npm scripts don't shape the native app here (no
// postinstall or EAS build hooks), so adding or renaming one must not cut existing builds off from
// updates. Listing sourceSkips replaces the preset's list, so the preset's entries are repeated.
// If a script ever runs during a build (postinstall, eas-build-*), remove PackageJsonScriptsAll.

/** @type {import('expo/fingerprint').Config} */
const config = {
  sourceSkips: [
    'PackageJsonAndroidAndIosScriptsIfNotContainRun',
    'ExpoConfigVersions',
    'ExpoConfigRuntimeVersionIfString',
    'EasJson',
    'Easignore',
    'AutolinkingConfigPaths',
    'PackageJsonScriptsAll',
  ],
};

module.exports = config;
