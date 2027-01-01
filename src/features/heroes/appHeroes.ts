import { requireOptionalNativeModule } from 'expo';
import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync } from 'expo-crypto';
import { Platform } from 'react-native';

import type { HeroesAccessInfo } from '@/api/heroesApi';
import { env } from '@/config/env';
import { fetchText } from '@/data/packSync';
import { deviceKeyValue } from '@/data/storage';
import { storeForPlatform } from '@/domain/supportOffers.ts';
import { heroesApi } from '@/features/account/appAccount';
import { testHeroesStore } from '@/features/support/devSupport';
import { IAP_NATIVE_MODULE } from '@/features/support/loadStore';
import { usesFakeStore } from '@/features/support/useSupport';
import { now } from '@/lib/clock';
import { inExpoGo } from '@/lib/expoGo';
import { log } from '@/lib/log';
import { useAccount } from '@/state/account';
import { heroesKeepFor, heroesUnlockedFor, useHeroes } from '@/state/heroes';
import { usePacks } from '@/state/packs';

import { createHeroesFlow, type HeroesFlow } from './heroesFlow';
import { createHeroesPacks, type HeroesPacks } from './heroesPacks';
import type { HeroesSource } from './heroesSource';

/* D108: the app's one Bible Heroes flow: the real store (expo-iap) or, in development and preview
   builds, the simulated store (D106), and the server (api/heroesApi.ts). */

type StoreModule = typeof import('./storeHeroesSource');
let storeSource: HeroesSource | null | undefined;

/** Null in Expo Go, on the web and in a build without the payment module. */
function realSource(): HeroesSource | null {
  if (storeSource !== undefined) return storeSource;
  const store = storeForPlatform(Platform.OS);
  storeSource = null;
  if (store && !inExpoGo() && requireOptionalNativeModule(IAP_NATIVE_MODULE) !== null) {
    try {
      // A plain require (eslint.config.js): Jest can't run import().
      storeSource = (require('./storeHeroesSource') as StoreModule).storeHeroesSource(store);
    } catch {
      log.warn('Bible Heroes payments are off: the payment module could not be loaded.');
    }
  }
  return storeSource;
}

export function heroesSource(): HeroesSource | null {
  return usesFakeStore() && testHeroesStore ? testHeroesStore : realSource();
}

/** The account that may claim and use purchases: signed in and past consent. */
export function heroesAccount(): string | null {
  const { consent, userId } = useAccount.getState();
  return consent === 'none' ? userId : null;
}

let flow: HeroesFlow | null = null;
type Changed = (access: HeroesAccessInfo | null) => Promise<void>;
const changedHandlers = new Set<Changed>();

/** Something to run after access changed (the paid packs, H6). */
export function onHeroesChanged(handler: Changed): () => void {
  changedHandlers.add(handler);
  return () => {
    changedHandlers.delete(handler);
  };
}

export function appHeroes(): HeroesFlow {
  flow ??= createHeroesFlow({
    api: heroesApi(),
    source: heroesSource,
    account: heroesAccount,
    state: {
      get: () => useHeroes.getState(),
      set: (access, owner) => useHeroes.getState().set(access, owner),
    },
    changed: async (access) => {
      for (const handler of changedHandlers) await handler(access).catch(() => undefined);
    },
  });
  return flow;
}

let packs: HeroesPacks | null = null;

/** D108, H6: the app's paid pack downloader (one per app). */
export function appHeroesPacks(): HeroesPacks {
  if (!packs) {
    const created = createHeroesPacks({
      kv: deviceKeyValue,
      api: heroesApi(),
      proof: async () => {
        if (heroesAccount()) return undefined;
        return (await heroesSource()?.proofs(false).catch(() => []))?.[0];
      },
      serverUrl: env.supabase?.url ?? null,
      fetchText,
      sha256: (text) =>
        digestStringAsync(CryptoDigestAlgorithm.SHA256, text, { encoding: CryptoEncoding.HEX }),
      now: () => now().toISOString(),
      unlocked: () => heroesUnlockedFor(useHeroes.getState(), heroesAccount(), now().toISOString()),
      keep: () => heroesKeepFor(useHeroes.getState(), heroesAccount(), now().toISOString()),
      apply: (lessons) => usePacks.getState().applyPaid(lessons),
      onLocked: () => appHeroes().refresh(),
    });
    onHeroesChanged(() => created.refresh());
    packs = created;
  }
  return packs;
}

