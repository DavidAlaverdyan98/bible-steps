import * as Network from 'expo-network';
import { AppState } from 'react-native';

import { whenBack, type TriggerSources } from './syncTriggers';

/* The app's event sources for the sync engine and pack updater, all in one place (D62). */

export const appSyncSources: TriggerSources = {
  onForeground: (run) => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
  },
  onNetworkBack: (run) => {
    const sub = Network.addNetworkStateListener(whenBack(run));
    return () => sub.remove();
  },
};
