/* The pure part of the app configuration: types and checks, no reading of process.env. */
import { z } from 'zod';

import { err, ok, type Result } from '@/lib/result';

/** D27: which lessons the app may show. */
export const CONTENT_CHANNELS = ['development', 'preview', 'production'] as const;
export type ContentChannel = (typeof CONTENT_CHANNELS)[number];

export type Env = {
  contentChannel: ContentChannel;
  feedbackUrl: string | undefined;
};

/** The raw values, as Expo puts them into the bundle. Unset and empty mean the same thing. */
export type RawEnv = {
  EXPO_PUBLIC_CONTENT_CHANNEL?: string | undefined;
  EXPO_PUBLIC_FEEDBACK_URL?: string | undefined;
};

const blankToUndefined = (value: unknown) => (value === '' ? undefined : value);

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
  EXPO_PUBLIC_FEEDBACK_URL: z.preprocess(blankToUndefined, z.string().optional()),
});

const httpsUrl = z.url({ protocol: /^https$/ });

/** The checked configuration, plus problems that don't stop the app (D44). */
export type ParsedEnv = { env: Env; warnings: string[] };

/**
 * Checks the variables. Pure, so tests can pass any values. A bad content channel is an error
 * (D27); a bad feedback link only hides "Send feedback" and gives a warning (D44). Warnings name
 * the variable, never its value.
 */
export function parseEnv(raw: RawEnv): Result<ParsedEnv> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return err(parsed.error.issues.map((issue) => issue.message).join('\n'));
  }
  const link = parsed.data.EXPO_PUBLIC_FEEDBACK_URL;
  const linkOk = link === undefined || httpsUrl.safeParse(link).success;
  return ok({
    env: {
      contentChannel: parsed.data.EXPO_PUBLIC_CONTENT_CHANNEL,
      feedbackUrl: linkOk ? link : undefined,
    },
    warnings: linkOk
      ? []
      : ['EXPO_PUBLIC_FEEDBACK_URL is not an https:// link, so "Send feedback" is hidden.'],
  });
}
