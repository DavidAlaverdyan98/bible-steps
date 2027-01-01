import { Platform } from 'react-native';
import { create } from 'zustand';

import type { HeroesProof } from '@/api/heroesApi';
import type { KeyValue } from '@/data/keyValue';
import { heroesPurchaseAction, HEROES_PLANS, type HeroesPlan } from '@/domain/heroesBilling.ts';
import { storeForPlatform } from '@/domain/supportOffers.ts';
import type { SupportStore } from '@/domain/supportPurchase.ts';
import { newId } from '@/lib/ids';

import type { HeroesOffer, HeroesOffers, HeroesSource } from './heroesSource';

/*
 * D106, D108, H9: the simulated store for Bible Heroes, in development and preview builds only
 * (imported only by src/features/support/devSupport.ts, which Metro leaves out of store-test and
 * production bundles). It plays the phone's store; the server's simulated store decides access,
 * so every server rule runs. Like a real store it remembers its purchase on this phone (a random
 * "sim-" ID, never money); "Forget this phone's store" plays a new phone.
 */

export const FAKE_HEROES_OUTCOMES = ['success', 'cancelled', 'pending', 'failed', 'offline'] as const;
export type FakeHeroesOutcome = (typeof FAKE_HEROES_OUTCOMES)[number];
export const FAKE_HEROES_OFFERS = ['ready', 'offline', 'unavailable'] as const;

const TOKEN_KEY = 'devHeroesStore:token';
const PRICES: Record<HeroesPlan, number> = { monthly: 1.99, quarterly: 4.99, yearly: 15.99 };

type FakeHeroes = {
  outcome: FakeHeroesOutcome;
  offers: (typeof FAKE_HEROES_OFFERS)[number];
  /** How long the fake store "thinks" (0 in tests). */
  delayMs: number;
};

/** In memory: the dev panel's choices for the next purchase. */
export const useFakeHeroes = create<FakeHeroes>()(() => ({
  outcome: 'success',
  offers: 'ready',
  delayMs: 700,
}));

const wait = (ms: number) =>
  ms > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms)) : Promise.resolve();

export function fakeHeroesOffers(): HeroesOffer[] {
  return HEROES_PLANS.map((plan) => ({
    plan,
    price: `$${PRICES[plan].toFixed(2)}`,
    amount: { price: PRICES[plan], currency: 'USD' },
    productId: `bibleheroes.${plan}`,
    basePlan: plan,
  }));
}

export function createFakeHeroesStore(kv: KeyValue, platform: SupportStore): HeroesSource & {
  forget: () => Promise<void>;
} {
  let onProof: ((p: HeroesProof) => Promise<unknown>) | null = null;
  let onError: ((code: string) => void) | null = null;
  const token = () => kv.getItem(TOKEN_KEY);
  const proof = (t: string): Extract<HeroesProof, { store: 'simulated' }> => ({
    store: 'simulated',
    platform,
    token: t,
  });

  return {
    kind: 'simulated',
    store: platform,
    offers(): Promise<HeroesOffers> {
      const state = useFakeHeroes.getState().offers;
      return Promise.resolve(state === 'ready' ? { state, offers: fakeHeroesOffers() } : { state });
    },
    async buy(offer, snapshot) {
      const action = heroesPurchaseAction(platform, snapshot.plans, snapshot.now);
      if (action === 'manage_other_store' || action === 'resolve_billing') return action;
      const { outcome, delayMs } = useFakeHeroes.getState();
      void (async () => {
        await wait(delayMs);
        if (outcome !== 'success') {
          onError?.(
            outcome === 'cancelled' ? 'user-cancelled'
            : outcome === 'pending' ? 'pending'
            : outcome === 'offline' ? 'network-error'
            : 'unknown',
          );
          return;
        }
        const saved = await token();
        if (action === 'change' && saved) {
          await onProof?.({ ...proof(saved), action: 'change_plan', plan: offer.plan });
          return;
        }
        const t = `sim-${newId()}`;
        await kv.setItem(TOKEN_KEY, t);
        await onProof?.({ ...proof(t), plan: offer.plan });
      })();
      return 'requested';
    },
    async proofs() {
      await wait(useFakeHeroes.getState().delayMs / 2);
      const t = await token();
      return t ? [proof(t)] : [];
    },
    start(proofHandler, errorHandler) {
      onProof = proofHandler;
      onError = errorHandler;
      return () => {
        if (onProof === proofHandler) onProof = null;
        if (onError === errorHandler) onError = null;
      };
    },
    manage: () => Promise.resolve(true),
    forget: () => kv.removeItem(TOKEN_KEY),
  };
}

/** This phone's store as the fake plays it; tests and the web use Google. */
export const fakePlatform = (): SupportStore => storeForPlatform(Platform.OS) ?? 'google';
