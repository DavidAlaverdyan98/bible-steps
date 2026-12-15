import type { ConfigContext, ExpoConfig } from 'expo/config';

import { googleIosUrlScheme } from './src/config/googleScheme.ts';
import { INVITE_DOMAIN, inviteLinkConfig } from './src/config/inviteDomain.ts';

// app.json holds the static config; this adds Google sign-in, whose iOS URL scheme comes from the
// iOS OAuth client ID (EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID, public; see docs/sharing.md), and the
// invite-link domain (D20, D77), set once in src/config/inviteDomain.ts.
export default ({ config }: ConfigContext): ExpoConfig => {
  const iosUrlScheme = googleIosUrlScheme(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  const links = inviteLinkConfig(INVITE_DOMAIN);
  const base = config as ExpoConfig;
  return {
    ...base,
    ios: { ...base.ios, associatedDomains: links.associatedDomains },
    android: { ...base.android, intentFilters: links.intentFilters },
    plugins: [
      ...(config.plugins ?? []),
      iosUrlScheme
        ? ['@react-native-google-signin/google-signin', { iosUrlScheme }]
        : '@react-native-google-signin/google-signin',
    ],
  };
};
