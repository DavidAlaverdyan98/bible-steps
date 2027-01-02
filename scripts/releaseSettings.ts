// Audit issue 9: a store build (production or store-test, D102) fails when a setting it needs is
// missing or still a placeholder. Pure: release-gate.ts passes the environment and the constants.
// Problems name the setting, never its value (AGENTS.md 6).

import { parseEnv, type RawEnv } from '../src/config/parseEnv';

/** The EAS profiles whose builds reach store testers or users. */
export const STORE_PROFILES: readonly string[] = ['production', 'store-test'];

/** Settings a store build can't work without: accounts and sign-in. The legal links (R27) are
 * constants since D107 (src/config/site.ts), checked by constantProblems. */
export const REQUIRED_SETTINGS = [
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
  'EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID',
] as const satisfies readonly (keyof RawEnv)[];

/** Optional settings: checked only when set. */
const OPTIONAL_SETTINGS = ['EXPO_PUBLIC_FEEDBACK_URL'] as const satisfies readonly (keyof RawEnv)[];

/**
 * Whether the settings check runs: as the EAS build hook for store profiles, and by hand only with
 * `--settings` (a shell on this PC has no EAS variables, so it would always fail).
 */
export function settingsCheckRuns(
  fromEasHook: boolean,
  profile: string | undefined,
  asked: boolean,
): boolean {
  return asked || (fromEasHook && profile !== undefined && STORE_PROFILES.includes(profile));
}

/** `.example` is reserved for placeholders (RFC 2606), so a value holding it isn't real yet. */
const isPlaceholder = (value: string) => /\.example\b|example\.(com|org|net)\b/i.test(value);

const LOCAL_HOST = /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i;

const ALL_SETTINGS: readonly (keyof RawEnv)[] = [
  'EXPO_PUBLIC_CONTENT_CHANNEL',
  'EXPO_PUBLIC_BUILD_PROFILE',
  ...REQUIRED_SETTINGS,
  ...OPTIONAL_SETTINGS,
];

/** The app's settings from a process environment. */
export function rawEnvFrom(env: Readonly<Record<string, string | undefined>>): RawEnv {
  return Object.fromEntries(ALL_SETTINGS.map((name) => [name, env[name]]));
}

/** Problems with the build's EXPO_PUBLIC_ settings. */
export function settingsProblems(env: RawEnv): string[] {
  const problems: string[] = [];
  for (const name of REQUIRED_SETTINGS) {
    const value = env[name]?.trim() ?? '';
    if (value === '') problems.push(`${name} is not set`);
    else if (isPlaceholder(value)) problems.push(`${name} is still a placeholder (.example)`);
  }
  for (const name of OPTIONAL_SETTINGS) {
    const value = env[name]?.trim() ?? '';
    if (value !== '' && isPlaceholder(value)) {
      problems.push(`${name} is still a placeholder (.example)`);
    }
  }
  const url = env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
  if (url !== '' && (!url.startsWith('https://') || LOCAL_HOST.test(url))) {
    problems.push('EXPO_PUBLIC_SUPABASE_URL is not a cloud https:// address');
  }
  // The app's own reading of the settings: whatever would turn a feature off fails the build.
  const parsed = parseEnv(env);
  if (!parsed.ok) problems.push(parsed.error);
  else problems.push(...parsed.value.warnings);
  return [...new Set(problems)];
}

/** Problems with the constants that ship in every build (src/config). */
export function constantProblems(constants: Record<string, string>): string[] {
  return Object.entries(constants)
    .filter(([, value]) => isPlaceholder(value))
    .map(([name]) => `${name} is still a placeholder (.example)`);
}
