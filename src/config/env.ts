import { log } from '@/lib/log';

import { parseEnv, type Env } from './parseEnv';

export * from './parseEnv';

function loadEnv(): Env {
  // Expo only inlines EXPO_PUBLIC_* values written out in full like this, so no destructuring.
  const result = parseEnv({
    EXPO_PUBLIC_CONTENT_CHANNEL: process.env.EXPO_PUBLIC_CONTENT_CHANNEL,
    EXPO_PUBLIC_FEEDBACK_URL: process.env.EXPO_PUBLIC_FEEDBACK_URL,
  });
  if (!result.ok) {
    // D27: a wrong content channel is a build mistake: stop with a message naming the variable.
    throw new Error(`Invalid app configuration:\n${result.error}`);
  }
  // D44: a bad optional value never stops the app. The warning names the variable, not its value.
  for (const warning of result.value.warnings) log.warn(warning);
  return result.value.env;
}

/** The app's configuration. The only place in the app that reads process.env. */
export const env: Env = loadEnv();
