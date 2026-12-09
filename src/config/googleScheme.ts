/**
 * The iOS URL scheme Google sign-in needs: the iOS OAuth client ID reversed. From
 * `123-abc.apps.googleusercontent.com` it gives `com.googleusercontent.apps.123-abc`, or null when the
 * ID is missing or not an iOS client ID. Used by app.config.ts at build time.
 */
export function googleIosUrlScheme(iosClientId: string | undefined): string | null {
  const match = /^([\w-]+)\.apps\.googleusercontent\.com$/.exec(iosClientId?.trim() ?? '');
  return match?.[1] ? `com.googleusercontent.apps.${match[1]}` : null;
}
