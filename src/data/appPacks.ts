import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync } from 'expo-crypto';

import { env } from '@/config/env';
import { usePacks } from '@/state/packs';

import { createPackUpdater, fetchText, packBaseUrl } from './packSync';
import { deviceKeyValue } from './storage';
import { appSyncSources } from './syncSources';

/**
 * Starts the lesson packs (R22, R24): shows the installed ones, then checks for newer ones now,
 * whenever the app comes to the front and when the network comes back (once there is a listener,
 * D62). Needs no account. Returns the function that stops it.
 */
export function startPacks(): () => void {
  const supabase = env.supabase;
  // D44: a build without a server keeps the bundled level 1 only.
  if (!supabase) return () => undefined;
  const updater = createPackUpdater(
    {
      kv: deviceKeyValue,
      baseUrl: packBaseUrl(supabase.url),
      fetchText,
      sha256: (text) =>
        digestStringAsync(CryptoDigestAlgorithm.SHA256, text, { encoding: CryptoEncoding.HEX }),
    },
    usePacks.getState().apply,
  );
  void updater.load().then(updater.update);
  const check = () => void updater.update();
  const stops = [appSyncSources.onForeground(check), appSyncSources.onNetworkBack(check)];
  return () => stops.forEach((stop) => stop());
}
