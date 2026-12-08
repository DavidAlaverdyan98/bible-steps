import { parseEnv, type Env } from './parseEnv';

export * from './parseEnv';

function loadEnv(): Env {
  // Expo only inlines EXPO_PUBLIC_* values written out in full like this, so no destructuring.
  const result = parseEnv({
    EXPO_PUBLIC_CONTENT_CHANNEL: process.env.EXPO_PUBLIC_CONTENT_CHANNEL,
    EXPO_PUBLIC_FEEDBACK_URL: process.env.EXPO_PUBLIC_FEEDBACK_URL,
  });
  if (!result.ok) {
    // A wrong value is a build mistake: stop at startup with a message that names the variable.
    throw new Error(`Invalid app configuration:\n${result.error}`);
  }
  return result.value;
}

/** The app's configuration. The only place in the app that reads process.env. */
export const env: Env = loadEnv();
