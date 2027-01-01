// https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');

const { guardTestCourse } = require('./scripts/metro-dev-content');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// D69: the made-up test course is bundled only on the development channel. D106: the test payment
// source also on preview, but never in a store-test build.
config.resolver.resolveRequest = guardTestCourse(
  () => process.env.EXPO_PUBLIC_CONTENT_CHANNEL,
  () => process.env.EXPO_PUBLIC_BUILD_PROFILE,
);

module.exports = config;
