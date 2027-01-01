import * as Network from 'expo-network';
import { AppState } from 'react-native';

import { whenBack, type TriggerSources } from './syncTriggers';

/* The app's event sources for the sync engine and pack updater, all in one place (D62). */

/** D100: the phone has a network that reaches the internet (not known to be unreachable). */
export async function isOnline(): Promise<boolean> {
  const state = await Network.getNetworkStateAsync();
  return state.isConnected === true && state.isInternetReachable !== false;
}

export const appSyncSources: TriggerSources = {
  onForeground: (run) => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
  },
  onNetworkBack: (run) => {
    const sub = Network.addNetworkStateListener(whenBack(run));
    // Some test environments return a subscription without remove().
    return () => sub?.remove?.();
  },
};
