// https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');

const { guardTestCourse } = require('./scripts/metro-dev-content');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// D69: the made-up test course is bundled only on the development channel.
config.resolver.resolveRequest = guardTestCourse(() => process.env.EXPO_PUBLIC_CONTENT_CHANNEL);

module.exports = config;
