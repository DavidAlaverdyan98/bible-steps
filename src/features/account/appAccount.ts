import Constants from 'expo-constants';
import * as Network from 'expo-network';
import { AppState } from 'react-native';

import { appleAvailable, nativeIdToken, nativeSignOut } from '@/api/nativeSignIn';
import { supabaseBackend } from '@/api/supabaseBackend';
import { env } from '@/config/env';
import { createSyncEngine } from '@/data/sync';
import { followSyncTriggers, whenBack } from '@/data/syncTriggers';
import { deviceTimeZone, now, today } from '@/lib/clock';
import { useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { useServer } from '@/state/server';
import { useSettings } from '@/state/settings';

import type { AccountDeps } from './accountFlow';

/* The real account dependencies: Supabase, the native sign-in sheets, the phone's clock, the
   app's stores and one sync engine. Null when this build has no Supabase settings (D44: accounts
   are off). */

let deps: AccountDeps | null | undefined;

export function accountDeps(): AccountDeps | null {
  if (deps === undefined) {
    if (!env.supabase) {
      deps = null;
      return deps;
    }
    const backend = supabaseBackend(env.supabase);
    const stores = {
      account: useAccount,
      progress: useProgress,
      settings: useSettings,
      server: useServer,
    };
    deps = {
      backend,
      idToken: nativeIdToken,
      signOutNative: nativeSignOut,
      stores,
      sync: createSyncEngine({
        backend,
        stores,
        now,
        timeZone: deviceTimeZone,
        appVersion: Constants.expoConfig?.version ?? '0.0.0',
        random: Math.random,
        timers: {
          set: (run, ms) => setTimeout(run, ms),
          clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
        },
      }),
      now,
      today,
    };
  }
  return deps;
}

/**
 * Syncs when a lesson is finished, the app comes to the front or the network comes back
 * (docs/architecture.md, "The phone's sync engine"). Returns the function that stops it.
 */
export function startSyncTriggers(account: AccountDeps): () => void {
  const engine = { request: () => void account.sync.syncNow() };
  return followSyncTriggers(engine, account.stores.progress, {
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
  });
}

export { appleAvailable };
