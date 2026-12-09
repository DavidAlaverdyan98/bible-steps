import { AppState } from 'react-native';

import type { TriggerSources } from './syncTriggers';

/* The app's event sources for the sync engine, all in one place (D62).

   No network listener yet: the development build installed on David's phone has no expo-network,
   and importing a native module the build lacks crashes the app at start. Without it, a failed
   request counts as offline and the engine tries again on its backoff timer (1 s up to 5 min),
   when the app comes to the front, after each finished lesson, and on pull-to-refresh or
   Me → Sync now.

   With the next development build (expo-network is already in package.json), plug it in here:

     import * as Network from 'expo-network';
     import { whenBack } from './syncTriggers';
     onNetworkBack: (run) => {
       const sub = Network.addNetworkStateListener(whenBack(run));
       return () => sub.remove();
     },
*/

export const appSyncSources: TriggerSources = {
  onForeground: (run) => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
  },
  onNetworkBack: () => () => undefined,
};
