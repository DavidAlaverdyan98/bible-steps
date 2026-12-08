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
  EXPO_PUBLIC_FEEDBACK_URL: z.preprocess(
    blankToUndefined,
    z
      .url({ protocol: /^https$/, error: 'EXPO_PUBLIC_FEEDBACK_URL must be an https:// link.' })
      .optional(),
  ),
});

/** Checks the variables. Pure, so tests can pass any values. */
export function parseEnv(raw: RawEnv): Result<Env> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return err(parsed.error.issues.map((issue) => issue.message).join('\n'));
  }
  return ok({
    contentChannel: parsed.data.EXPO_PUBLIC_CONTENT_CHANNEL,
    feedbackUrl: parsed.data.EXPO_PUBLIC_FEEDBACK_URL,
  });
}
