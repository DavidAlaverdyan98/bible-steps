import { fetchProducts, type ProductSubscription } from 'expo-iap';
import { Linking } from 'react-native';

import {
  HEROES_APPLE_IDS,
  HEROES_GOOGLE_ID,
  heroesPlan,
  type HeroesPlan,
} from '@/domain/heroesBilling.ts';
import type { SupportStore } from '@/domain/supportPurchase.ts';
import { heroesPort } from '@/features/billing/heroesPort';
import { heroesManageUrl } from '@/features/support/manageLink';

import type { HeroesOffer, HeroesOffers, HeroesSource } from './heroesSource';

/* D108: this phone's store for Bible Heroes, through expo-iap and the one shared listener
   (features/billing/nativeBilling.ts). Loaded only behind the native module check (appHeroes.ts).
   Prices and periods come only from the store. */

export function storeHeroesSource(store: SupportStore): HeroesSource {
  let port: ReturnType<typeof heroesPort> | null = null;

  function offersOf(products: ProductSubscription[]): HeroesOffer[] {
    const out: HeroesOffer[] = [];
    for (const product of products) {
      if (store === 'apple') {
        const plan = heroesPlan('apple', product.id, null);
        if (plan) {
          out.push({
            plan,
            price: product.displayPrice,
            amount: typeof product.price === 'number' ? { price: product.price, currency: product.currency } : null,
            productId: product.id,
            basePlan: null,
          });
        }
        continue;
      }
      const seen = new Set<HeroesPlan>();
      for (const offer of product.subscriptionOffers ?? []) {
        const plan = heroesPlan('google', product.id, offer.basePlanIdAndroid ?? null);
        // The base plan's own offer only, once per plan. No trials or promotions (D108).
        if (!plan || seen.has(plan) || !offer.offerTokenAndroid) continue;
        seen.add(plan);
        out.push({
          plan,
          price: offer.displayPrice,
          amount: offer.currency ? { price: offer.price, currency: offer.currency } : null,
          productId: product.id,
          basePlan: plan,
          offerToken: offer.offerTokenAndroid,
        });
      }
    }
    return out;
  }

  return {
    kind: 'store',
    store,
    async offers(): Promise<HeroesOffers> {
      try {
        const skus = store === 'apple' ? [...HEROES_APPLE_IDS] : [HEROES_GOOGLE_ID];
        const products = ((await fetchProducts({ skus, type: 'subs' })) ?? []) as ProductSubscription[];
        const offers = offersOf(products);
        return offers.length > 0 ? { state: 'ready', offers } : { state: 'unavailable' };
      } catch {
        return { state: 'offline' };
      }
    },
    async buy(offer, snapshot) {
      if (!port) return 'unavailable';
      try {
        const r = await port.buy(
          { id: offer.productId, basePlan: offer.basePlan, offerToken: offer.offerToken },
          snapshot,
        );
        return r;
      } catch {
        return 'failed';
      }
    },
    async proofs(restore) {
      if (!port) return [];
      return await port.proofs(restore);
    },
    start(onProof, onError) {
      port = heroesPort({ store, verify: onProof, onError });
      const stop = port.start();
      void port.resume().catch(() => undefined);
      return () => {
        stop();
        port = null;
      };
    },
    async manage() {
      try {
        await Linking.openURL(heroesManageUrl(store));
        return true;
      } catch {
        return false;
      }
    },
  };
}
