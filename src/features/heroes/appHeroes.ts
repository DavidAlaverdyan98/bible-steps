import { requireOptionalNativeModule } from 'expo';
import type { HeroesAccessInfo } from '@/api/heroesApi';
import { Platform } from 'react-native';

import { storeForPlatform } from '@/domain/supportOffers.ts';
import { heroesApi } from '@/features/account/appAccount';
import { IAP_NATIVE_MODULE } from '@/features/support/loadStore';
import { testHeroesStore } from '@/features/support/devSupport';
import { usesFakeStore } from '@/features/support/useSupport';
import { inExpoGo } from '@/lib/expoGo';
import { log } from '@/lib/log';
import { useAccount } from '@/state/account';
import { useHeroes } from '@/state/heroes';

import { createHeroesFlow, type HeroesFlow } from './heroesFlow';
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
