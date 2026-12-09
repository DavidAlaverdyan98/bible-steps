import type { ConfigContext, ExpoConfig } from 'expo/config';

import { googleIosUrlScheme } from './src/config/googleScheme.ts';

// app.json holds the static config; this adds Google sign-in, whose iOS URL scheme comes from the
// iOS OAuth client ID (EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID, public; see docs/sharing.md).
export default ({ config }: ConfigContext): ExpoConfig => {
  const iosUrlScheme = googleIosUrlScheme(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  return {
    ...(config as ExpoConfig),
    plugins: [
      ...(config.plugins ?? []),
      iosUrlScheme
        ? ['@react-native-google-signin/google-signin', { iosUrlScheme }]
        : '@react-native-google-signin/google-signin',
    ],
  };
};
