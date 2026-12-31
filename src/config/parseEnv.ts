/* The pure part of the app configuration: types and checks, no reading of process.env. */
import { z } from 'zod';

import { err, ok, type Result } from '@/lib/result';

/** D27: which lessons the app may show. */
export const CONTENT_CHANNELS = ['development', 'preview', 'production'] as const;
export type ContentChannel = (typeof CONTENT_CHANNELS)[number];

/**
 * The EAS profiles that set EXPO_PUBLIC_BUILD_PROFILE. Only `store-test` changes the app: a store
 * build (Play internal testing, TestFlight) with real store payments, the dev server and preview
 * content, but no developer tools, marked as a test version on screen (D102).
 */
export const STORE_TEST_PROFILE = 'store-test';

/** The Supabase project the app talks to. Both values are public (the publishable key). */
export type SupabaseEnv = { url: string; publishableKey: string };

export type Env = {
  contentChannel: ContentChannel;
  feedbackUrl: string | undefined;
  /** Undefined: accounts are off in this build (D44), the app still works offline. */
  supabase: SupabaseEnv | undefined;
  googleWebClientId: string | undefined;
  googleIosClientId: string | undefined;
  privacyUrl: string | undefined;
  termsUrl: string | undefined;
  /** D102: a store-test build (EXPO_PUBLIC_BUILD_PROFILE=store-test). */
  storeTest: boolean;
};

/** The raw values, as Expo puts them into the bundle. Unset and empty mean the same thing. */
export type RawEnv = {
  EXPO_PUBLIC_CONTENT_CHANNEL?: string | undefined;
  EXPO_PUBLIC_FEEDBACK_URL?: string | undefined;
  EXPO_PUBLIC_SUPABASE_URL?: string | undefined;
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string | undefined;
  EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?: string | undefined;
  EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?: string | undefined;
  EXPO_PUBLIC_PRIVACY_URL?: string | undefined;
  EXPO_PUBLIC_TERMS_URL?: string | undefined;
  EXPO_PUBLIC_BUILD_PROFILE?: string | undefined;
};

const blankToUndefined = (value: unknown) => (value === '' ? undefined : value);
const optional = z.preprocess(blankToUndefined, z.string().trim().optional());

const schema = z.object({
  EXPO_PUBLIC_CONTENT_CHANNEL: z.preprocess(
    blankToUndefined,
    z
      .enum(CONTENT_CHANNELS, {
        error: (issue) =>
          `EXPO_PUBLIC_CONTENT_CHANNEL must be one of ${CONTENT_CHANNELS.join(', ')} ` +
          `(got "${String(issue.input)}").`,
      })
      // D27: forgetting the variable can only hide drafts, never show them.
      .default('production'),
  ),
  EXPO_PUBLIC_FEEDBACK_URL: optional,
  EXPO_PUBLIC_SUPABASE_URL: optional,
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: optional,
  EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: optional,
  EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: optional,
  EXPO_PUBLIC_PRIVACY_URL: optional,
  EXPO_PUBLIC_TERMS_URL: optional,
  EXPO_PUBLIC_BUILD_PROFILE: optional,
});

const httpsUrl = z.url({ protocol: /^https$/ });
// http only for a local Supabase on the developer's PC.
const serverUrl = z.url({ protocol: /^https?$/ });

/** A Supabase secret key (new `sb_secret_` keys, or a legacy JWT with the service role). */
function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const payload = key.split('.')[1];
  if (payload === undefined) return false;
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return /"role"\s*:\s*"service_role"/.test(json);
  } catch {
    return false;
  }
}

/**
 * D102: whether the preview-only tools (speed panel, "Reset progress") show. Preview and
 * development channels show them; production and store-test builds never do. The dev gallery and
 * the other development-only tools follow __DEV__ instead.
 */
export function previewToolsShown(env: Pick<Env, 'contentChannel' | 'storeTest'>): boolean {
  return env.contentChannel !== 'production' && !env.storeTest;
}

/** The checked configuration, plus problems that don't stop the app (D44). */
export type ParsedEnv = { env: Env; warnings: string[] };

/**
 * Checks the variables. Pure, so tests can pass any values. A bad content channel is an error
 * (D27); anything else that is wrong only turns its feature off and gives a warning (D44). Warnings
 * name the variable, never its value.
 */
export function parseEnv(raw: RawEnv): Result<ParsedEnv> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return err(parsed.error.issues.map((issue) => issue.message).join('\n'));
  }
  const d = parsed.data;
  const warnings: string[] = [];
  const link = (name: keyof RawEnv, value: string | undefined, effect: string) => {
    if (value === undefined || httpsUrl.safeParse(value).success) return value;
    warnings.push(`${name} is not an https:// link, so ${effect}.`);
    return undefined;
  };

  const privacyUrl = link(
    'EXPO_PUBLIC_PRIVACY_URL',
    d.EXPO_PUBLIC_PRIVACY_URL,
    'the privacy link is hidden',
  );
  const termsUrl = link(
    'EXPO_PUBLIC_TERMS_URL',
    d.EXPO_PUBLIC_TERMS_URL,
    'the terms link is hidden',
  );

  let supabase: SupabaseEnv | undefined;
  const url = d.EXPO_PUBLIC_SUPABASE_URL;
  const key = d.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url !== undefined || key !== undefined) {
    const off = 'so accounts are off in this build.';
    if (url === undefined || key === undefined || !serverUrl.safeParse(url).success) {
      warnings.push(
        'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY must both be set, the ' +
          `URL as an http(s):// link, ${off}`,
      );
    } else if (isSecretKey(key)) {
      // AGENTS.md 6: never ship the secret key. The warning doesn't repeat it.
      warnings.push(`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY holds a secret key, ${off}`);
    } else if (privacyUrl === undefined || termsUrl === undefined) {
      // R27: the consent boxes must link to both documents.
      warnings.push(`EXPO_PUBLIC_PRIVACY_URL and EXPO_PUBLIC_TERMS_URL are both needed, ${off}`);
    } else {
      supabase = { url, publishableKey: key };
    }
  }

  return ok({
    env: {
      contentChannel: d.EXPO_PUBLIC_CONTENT_CHANNEL,
      feedbackUrl: link(
        'EXPO_PUBLIC_FEEDBACK_URL',
        d.EXPO_PUBLIC_FEEDBACK_URL,
        '"Send feedback" is hidden',
      ),
      supabase,
      googleWebClientId: d.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      googleIosClientId: d.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
      privacyUrl: link(
        'EXPO_PUBLIC_PRIVACY_URL',
        d.EXPO_PUBLIC_PRIVACY_URL,
        'the privacy link is hidden',
      ),
      termsUrl: link('EXPO_PUBLIC_TERMS_URL', d.EXPO_PUBLIC_TERMS_URL, 'the terms link is hidden'),
      storeTest: d.EXPO_PUBLIC_BUILD_PROFILE === STORE_TEST_PROFILE,
    },
    warnings,
  });
}
