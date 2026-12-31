import { existsSync } from 'node:fs';

import type { ConfigContext, ExpoConfig } from 'expo/config';

import { blockedAndroidPermissions } from './src/config/androidPermissions.ts';
import { googleIosUrlScheme } from './src/config/googleScheme.ts';
import { INVITE_DOMAIN, inviteLinkConfig } from './src/config/inviteDomain.ts';

// app.json holds the static config; this adds Google sign-in, whose iOS URL scheme comes from the
// iOS OAuth client ID (EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID, public; see docs/sharing.md), and the
// invite-link domain (D20, D77), set once in src/config/inviteDomain.ts, and Firebase's
// google-services.json for Android push (R40, D79): on EAS from the file variable
// GOOGLE_SERVICES_JSON, on this PC from ./google-services.json (gitignored). Without either, the
// build has no push token, and everything else works. Android permissions the app never uses are
// blocked (audit issue 11); development builds keep the one React Native's developer tools need.
const LOCAL_GOOGLE_SERVICES = './google-services.json';

function googleServicesFile(): string | undefined {
  const fromEas = process.env.GOOGLE_SERVICES_JSON;
  if (fromEas) return fromEas;
  return existsSync(LOCAL_GOOGLE_SERVICES) ? LOCAL_GOOGLE_SERVICES : undefined;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const iosUrlScheme = googleIosUrlScheme(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
  const links = inviteLinkConfig(INVITE_DOMAIN);
  const firebase = googleServicesFile();
  const base = config as ExpoConfig;
  return {
    ...base,
    ios: { ...base.ios, associatedDomains: links.associatedDomains },
    android: {
      ...base.android,
      intentFilters: links.intentFilters,
      blockedPermissions: blockedAndroidPermissions(process.env.EAS_BUILD_PROFILE),
      ...(firebase !== undefined && { googleServicesFile: firebase }),
    },
    plugins: [
      ...(config.plugins ?? []),
      iosUrlScheme
        ? ['@react-native-google-signin/google-signin', { iosUrlScheme }]
        : '@react-native-google-signin/google-signin',
    ],
  };
};
