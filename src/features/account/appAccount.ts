import Constants from 'expo-constants';

import type { ChallengesApi } from '@/api/challengesApi';
import type { EmailAuthApi } from '@/api/emailAuth';
import type { FacebookApi } from '@/api/facebookSignIn';
import type { SupportApi } from '@/api/supportApi';
import type { FriendsApi } from '@/api/friendsApi';
import { appleAvailable, googleAvailable, nativeIdToken, nativeSignOut } from '@/api/nativeSignIn';
import { supabaseBackend } from '@/api/supabaseBackend';
import { env } from '@/config/env';
import { createSyncEngine } from '@/data/sync';
import { appSyncSources, isOnline } from '@/data/syncSources';
import { followSyncTriggers } from '@/data/syncTriggers';
import { useChallenges } from '@/features/challenges/challengesFlow';
import { deviceTimeZone, now, today } from '@/lib/clock';
import { useAccount } from '@/state/account';
import { useLampChoice } from '@/state/lampChoice';
import { useProgress } from '@/state/progress';
import { useServer } from '@/state/server';
import { useSettings } from '@/state/settings';

import type { AccountDeps } from './accountFlow';
import { syncAccount } from './upkeep';

/* The real account dependencies: Supabase, the native sign-in sheets, the phone's clock, the
   app's stores and one sync engine. Null when this build has no Supabase settings (D44: accounts
   are off). */

let deps: AccountDeps | null | undefined;
let friends: FriendsApi | null = null;
let challenges: ChallengesApi | null = null;
let support: SupportApi | null = null;
let emailAuth: EmailAuthApi | null = null;
let facebook: FacebookApi | null = null;

export function accountDeps(): AccountDeps | null {
  if (deps === undefined) {
    if (!env.supabase) {
      deps = null;
      return deps;
    }
    const backend = supabaseBackend(env.supabase);
    friends = backend.friends;
    challenges = backend.challenges;
    support = backend.support;
    emailAuth = backend.emailAuth;
    facebook = backend.facebook;
    const stores = {
      account: useAccount,
      progress: useProgress,
      settings: useSettings,
      server: useServer,
      lamps: useLampChoice,
    };
    deps = {
      backend,
      idToken: nativeIdToken,
      signOutNative: nativeSignOut,
      setAuthLanguage: backend.emailAuth.setLanguage,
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
        // D78: every sync brings the challenges along; kept in memory only. Ignore replies older
        // than a local leave/join/create so a stale sync never brings back a left challenge.
        challengesRevision: () => useChallenges.getState().revision,
        onChallenges: (list, rev) => useChallenges.getState().loaded(list, rev),
        // D100: a sync that got no answer tells "no network" from "server out of reach".
        isOnline,
      }),
      now,
      today,
    };
  }
  return deps;
}

/** D92: the support server, on the same Supabase session; null when accounts are off. */
export function supportApi(): SupportApi | null {
  accountDeps();
  return support;
}

/** D105: email sign-in, on the same Supabase session; null when accounts are off. */
export function emailAuthApi(): EmailAuthApi | null {
  accountDeps();
  return emailAuth;
}

/** D105: Facebook sign-in, on the same Supabase session; null when accounts are off. */
export function facebookApi(): FacebookApi | null {
  accountDeps();
  return facebook;
}

/** The friends API (R34–R36), on the same Supabase session; null when accounts are off. */
export function friendsApi(): FriendsApi | null {
  accountDeps();
  return friends;
}

/** The challenges API (R38, D78), on the same Supabase session; null when accounts are off. */
export function challengesApi(): ChallengesApi | null {
  accountDeps();
  return challenges;
}

/**
 * Syncs when a lesson is finished, the app comes to the front or the network comes back
 * (docs/architecture.md, "The phone's sync engine"; sources in src/data/syncSources.ts).
 * Returns the function that stops it.
 */
export function startSyncTriggers(account: AccountDeps): () => void {
  const engine = { request: () => void syncAccount(account) };
  return followSyncTriggers(engine, account.stores.progress, appSyncSources);
}

export { appleAvailable, googleAvailable, syncAccount };
