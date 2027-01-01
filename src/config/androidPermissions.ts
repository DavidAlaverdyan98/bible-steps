/**
 * Android permissions the app never uses that its libraries or Expo's template add (audit issue
 * 11). The app reads and writes only its own storage (SQLite, the cache for shared certificates),
 * so it needs no external storage. Removed with `android.blockedPermissions` in app.config.ts.
 */
const NEVER_USED = [
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
] as const;

/** React Native's developer tools draw over other apps with it; no other build needs it. */
const DEVELOPER_ONLY = 'android.permission.SYSTEM_ALERT_WINDOW';

/**
 * The permissions to block for a build. `easProfile`: EAS_BUILD_PROFILE, unset for a build made on
 * this PC (`npx expo run:android`), which is always a development build.
 */
export function blockedAndroidPermissions(easProfile: string | undefined): string[] {
  const developer = easProfile === undefined || easProfile === '' || easProfile === 'development';
  return developer ? [...NEVER_USED] : [...NEVER_USED, DEVELOPER_ONLY];
}
