import Constants from 'expo-constants';

import { appleAvailable, nativeIdToken, nativeSignOut } from '@/api/nativeSignIn';
import { supabaseBackend } from '@/api/supabaseBackend';
import { env } from '@/config/env';
import { deviceTimeZone, now, today } from '@/lib/clock';
import { useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { useSettings } from '@/state/settings';

import type { AccountDeps } from './accountFlow';

/* The real account dependencies: Supabase, the native sign-in sheets, the phone's clock and the
   app's stores. Null when this build has no Supabase settings (D44: accounts are off). */

let deps: AccountDeps | null | undefined;

export function accountDeps(): AccountDeps | null {
  if (deps === undefined) {
    deps = env.supabase
      ? {
          backend: supabaseBackend(env.supabase),
          idToken: nativeIdToken,
          signOutNative: nativeSignOut,
          stores: { account: useAccount, progress: useProgress, settings: useSettings },
          now,
          today,
          timeZone: deviceTimeZone,
          appVersion: Constants.expoConfig?.version ?? '0.0.0',
        }
      : null;
  }
  return deps;
}

export { appleAvailable };
