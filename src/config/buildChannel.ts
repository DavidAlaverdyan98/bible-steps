import * as Updates from 'expo-updates';

/**
 * The EAS Update channel this build was made for (`channel` in eas.json: preview, store-test or
 * production), read from the installed build itself, so an update can't change it. Null in
 * development builds, Expo Go and the web.
 */
export function buildChannel(): string | null {
  try {
    const channel = Updates.channel;
    return typeof channel === 'string' && channel.length > 0 ? channel : null;
  } catch {
    return null;
  }
}
