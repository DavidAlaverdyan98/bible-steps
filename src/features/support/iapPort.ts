import Constants from 'expo-constants';
import {
  deepLinkToSubscriptions,
  fetchProducts,
  finishTransaction,
  getAvailablePurchases,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  restorePurchases,
  type Product,
  type ProductSubscription,
  type Purchase,
} from 'expo-iap';
import { Linking } from 'react-native';

import { amountOf, shortPrice } from '@/domain/supportOffers.ts';
import {
  APPLE_SUBSCRIPTIONS,
  classifyProduct,
  GIFT_PRODUCTS,
  GOOGLE_SUBSCRIPTION_ID,
  type SupportStore,
} from '@/domain/supportPurchase.ts';
import { log } from '@/lib/log';

import { StoreError, type StorePort, type StorePurchase } from './storePort';
import type { SupportOffer } from './supportSource';

/* D92: the phone's store through expo-iap (https://openiap.dev/docs/setup/expo). Prices are the
   store's own text. Purchase IDs and tokens are never logged. */

const codeOf = (e: unknown): string =>
  typeof e === 'object' && e !== null && 'code' in e && typeof e.code === 'string'
    ? e.code
    : 'unknown';

/** Google Play's subscription page for our plan; the App Store's on the web (other phones). */
export function manageUrl(store: SupportStore): string {
  const pkg = Constants.expoConfig?.android?.package ?? '';
  return store === 'google'
    ? `https://play.google.com/store/account/subscriptions?sku=${GOOGLE_SUBSCRIPTION_ID}&package=${encodeURIComponent(pkg)}`
    : 'https://apps.apple.com/account/subscriptions';
}

export function iapPort(store: SupportStore): StorePort {
  let connected: Promise<boolean> | null = null;
  /** Google: the offer token of each base plan, needed to buy it. */
  const offerTokens = new Map<string, string>();

  const connect = () => {
    connected ??= initConnection().catch((e: unknown) => {
      connected = null;
      throw new StoreError(codeOf(e));
    });
    return connected;
  };

  const toPurchase = (p: Purchase): StorePurchase | null => {
    const basePlanId = store === 'google' ? (p.currentPlanId ?? null) : null;
    const info = classifyProduct(store, p.productId, basePlanId);
    if (!info) return null;
    const proof =
      store === 'google'
        ? p.purchaseToken
          ? { store, purchaseToken: p.purchaseToken, productId: p.productId }
          : null
        : /^[0-9]{1,30}$/.test(p.id)
          ? { store, transactionId: p.id }
          : null;
    return {
      kind: info.kind,
      productId: p.productId,
      basePlanId: info.planId,
      state: p.purchaseState,
      proof,
      raw: p,
    };
  };

  const subscriptionOffers = (products: ProductSubscription[]): SupportOffer[] => {
    const out: SupportOffer[] = [];
    for (const product of products) {
      if (store === 'apple') {
        const amount = amountOf(store, product.id, null);
        if (amount !== null) {
          out.push({
            kind: 'monthly',
            amount,
            price: product.displayPrice,
            label: shortPrice(product.displayPrice),
          });
        }
        continue;
      }
      for (const offer of product.subscriptionOffers ?? []) {
        const plan = offer.basePlanIdAndroid ?? null;
        const amount = plan ? amountOf(store, product.id, plan) : null;
        // The base plan's own offer only (no promotional offers), once per plan.
        if (amount === null || !plan || !offer.offerTokenAndroid || offerTokens.has(plan)) continue;
        offerTokens.set(plan, offer.offerTokenAndroid);
        out.push({
          kind: 'monthly',
          amount,
          price: offer.displayPrice,
          label: shortPrice(offer.displayPrice),
        });
      }
    }
    return out;
  };

  const giftOffers = (products: Product[]): SupportOffer[] =>
    products.flatMap((product) => {
      const amount = amountOf(store, product.id, null);
      return amount === null
        ? []
        : [
            {
              kind: 'once' as const,
              amount,
              price: product.displayPrice,
              label: shortPrice(product.displayPrice),
            },
          ];
    });

  return {
    store,
    async offers() {
      try {
        await connect();
        offerTokens.clear();
        const subs = (await fetchProducts({
          skus: store === 'google' ? [GOOGLE_SUBSCRIPTION_ID] : APPLE_SUBSCRIPTIONS,
          type: 'subs',
        })) as ProductSubscription[] | null;
        const gifts = (await fetchProducts({ skus: [...GIFT_PRODUCTS], type: 'in-app' })) as
          Product[] | null;
        const offers = [...subscriptionOffers(subs ?? []), ...giftOffers(gifts ?? [])];
        return offers.length > 0
          ? { ok: true, offers: offers.sort((a, b) => a.amount - b.amount) }
          : { ok: false, error: 'unavailable' };
      } catch (e) {
        const code = codeOf(e);
        log.warn('Store prices could not be read', code);
        return {
          ok: false,
          error: code === 'network-error' || code === 'service-timeout' ? 'offline' : 'unavailable',
        };
      }
    },
    async buy({ ref, accountId, replaces }) {
      await connect();
      try {
        if (ref.kind === 'once') {
          await requestPurchase({
            type: 'in-app',
            request: {
              google: { skus: [ref.productId], obfuscatedAccountId: accountId },
              apple: { sku: ref.productId, appAccountToken: accountId },
            },
          });
          return;
        }
        const offerToken = ref.basePlanId ? offerTokens.get(ref.basePlanId) : undefined;
        if (store === 'google' && !offerToken) throw new StoreError('item-unavailable');
        await requestPurchase({
          type: 'subs',
          request: {
            google: {
              skus: [ref.productId],
              subscriptionOffers: offerToken ? [{ sku: ref.productId, offerToken }] : [],
              obfuscatedAccountId: accountId,
              // D92: a plan change replaces the running plan (mode from GOOGLE_PLAN_CHANGE_MODE).
              ...(replaces !== null && {
                purchaseToken: replaces.token,
                subscriptionProductReplacementParams: {
                  oldProductId: GOOGLE_SUBSCRIPTION_ID,
                  replacementMode: replaces.mode,
                },
              }),
            },
            apple: { sku: ref.productId, appAccountToken: accountId },
          },
        });
      } catch (e) {
        throw e instanceof StoreError ? e : new StoreError(codeOf(e));
      }
    },
    listen(onPurchase, onError) {
      const a = purchaseUpdatedListener((p) => {
        const purchase = toPurchase(p);
        if (purchase) onPurchase(purchase);
      });
      const b = purchaseErrorListener((e) => onError(new StoreError(e.code ?? 'unknown')));
      return () => {
        a.remove();
        b.remove();
      };
    },
    async finish(purchase) {
      await finishTransaction({
        purchase: purchase.raw as Purchase,
        isConsumable: purchase.kind === 'once',
      });
    },
    async owned() {
      await connect();
      const all = await getAvailablePurchases();
      return all.flatMap((p) => {
        const purchase = toPurchase(p);
        return purchase ? [purchase] : [];
      });
    },
    async restore() {
      await connect();
      await restorePurchases();
    },
    async manage() {
      if (store === 'apple') {
        await deepLinkToSubscriptions();
        return;
      }
      await Linking.openURL(manageUrl('google'));
    },
  };
}
