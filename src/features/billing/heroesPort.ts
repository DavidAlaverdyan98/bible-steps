import { finishTransaction, type Purchase } from 'expo-iap';

import {
  HEROES_GOOGLE_ID,
  heroesPlan,
  heroesPurchaseAction,
  type HeroesState,
} from '@/domain/heroesBilling.ts';
import {
  GOOGLE_PLAN_CHANGE_MODE,
  shouldFinish,
  shouldVerify,
  type VerifyOutcome,
} from '@/domain/supportPayments.ts';
import type { SupportStore } from '@/domain/supportPurchase.ts';
import { billingOwned, connectBilling, listenBilling, openBillingSheet } from './nativeBilling';

/** Proofs from the real stores (api/heroesApi.ts also has the simulated store's). */
export type HeroesProof =
  { store: 'apple'; signedTransaction: string } | { store: 'google'; purchaseToken: string };

type Options = {
  store: SupportStore;
  verify: (proof: HeroesProof) => Promise<VerifyOutcome>;
  onError: (code: string) => void;
};

/** H4 transport. H5 supplies store verification and the current server snapshot. */
export function heroesPort({ store, verify, onError }: Options) {
  const running = new Map<string, Promise<VerifyOutcome>>();

  async function settle(p: Purchase, proof: HeroesProof): Promise<VerifyOutcome> {
    const outcome = await verify(proof);
    // The server has already acknowledged Play. Only StoreKit needs a client finish.
    if (store === 'apple' && shouldFinish(outcome))
      await finishTransaction({ purchase: p, isConsumable: false });
    return outcome;
  }

  async function process(p: Purchase): Promise<VerifyOutcome> {
    if (!shouldVerify(p.purchaseState)) return 'pending';
    const signed = p.purchaseToken;
    if (!signed) return 'failed';
    const key = store === 'google' ? signed : p.id;
    const pending = running.get(key);
    if (pending) return pending;
    const proof: HeroesProof =
      store === 'apple' ? { store, signedTransaction: signed } : { store, purchaseToken: signed };
    const work = settle(p, proof).finally(() => running.delete(key));
    running.set(key, work);
    return work;
  }

  return {
    start() {
      const stop = listenBilling('heroes', {
        purchase: (p) => {
          void process(p).catch(() => onError('verification_failed'));
        },
        error: onError,
      });
      void connectBilling().catch(() => onError('billing_unavailable'));
      return stop;
    },
    /** The store's purchases now, unverified: the server checks each one (D108). */
    async proofs(restore = false): Promise<HeroesProof[]> {
      const owned = await billingOwned('heroes', restore, store === 'apple');
      return owned.flatMap((p): HeroesProof[] => {
        if (!p.purchaseToken) return [];
        return [store === 'apple' ? { store, signedTransaction: p.purchaseToken } : { store, purchaseToken: p.purchaseToken }];
      });
    },
    async resume(restore = false) {
      const owned = await billingOwned('heroes', restore, store === 'apple');
      return Promise.all(owned.map((p) => process(p).catch(() => 'failed' as const)));
    },
    async buy(
      offer: { id: string; basePlan: string | null; offerToken?: string },
      snapshot: { plans: (HeroesState & { store: SupportStore })[]; now: string },
    ) {
      if (!heroesPlan(store, offer.id, offer.basePlan)) return 'unavailable';
      const action = heroesPurchaseAction(store, snapshot.plans, snapshot.now);
      if (action !== 'buy' && action !== 'change') return action;
      if (store === 'apple') {
        await openBillingSheet(offer.id, { type: 'subs', request: { apple: { sku: offer.id } } });
      } else {
        if (!offer.offerToken) return 'unavailable';
        const old = (await billingOwned('heroes')).find((p) => p.productId === HEROES_GOOGLE_ID);
        if (action === 'change' && !old?.purchaseToken) return 'resolve_billing';
        if (action === 'buy' && old) return 'restore';
        await openBillingSheet(offer.id, {
          type: 'subs',
          request: {
            google: {
              skus: [offer.id],
              subscriptionOffers: [{ sku: offer.id, offerToken: offer.offerToken }],
              ...(old?.purchaseToken && {
                purchaseToken: old.purchaseToken,
                subscriptionProductReplacementParams: {
                  oldProductId: HEROES_GOOGLE_ID,
                  replacementMode: GOOGLE_PLAN_CHANGE_MODE,
                },
              }),
            },
          },
        });
      }
      return 'requested';
    },
  };
}
