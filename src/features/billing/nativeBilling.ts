import {
  getAvailablePurchases,
  getPendingTransactionsIOS,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  restorePurchases,
  type Purchase,
} from 'expo-iap';

import { HEROES_APPLE_IDS, HEROES_GOOGLE_ID } from '@/domain/heroesBilling.ts';
import { storeErrorOutcome } from '@/domain/supportPayments.ts';
import {
  APPLE_SUBSCRIPTIONS,
  GIFT_PRODUCTS,
  GOOGLE_SUBSCRIPTION_ID,
} from '@/domain/supportPurchase.ts';

type Family = 'heroes' | 'support';
type Receiver = { purchase: (p: Purchase) => void; error: (code: string) => void };

// Hints for routing only. Verification and access are decided on the server.
function family(id: string): Family | null {
  if (id === HEROES_GOOGLE_ID || HEROES_APPLE_IDS.includes(id)) return 'heroes';
  if (
    id === GOOGLE_SUBSCRIPTION_ID ||
    APPLE_SUBSCRIPTIONS.includes(id) ||
    GIFT_PRODUCTS.some((gift) => id === gift)
  )
    return 'support';
  return null;
}

/** Loaded only behind the native module check. One connection and one native listener pair. */
let connection: Promise<void> | undefined;
let stop: (() => void) | undefined;
const receivers = new Map<Family, Receiver>();
let sheet: string | null = null;

export function connectBilling() {
  connection ??= initConnection()
    .then((ready) => {
      if (!ready) throw new Error('billing_unavailable');
    })
    .catch((e: unknown) => {
      connection = undefined;
      throw e;
    });
  return connection;
}

export function listenBilling(kind: Family, receiver: Receiver) {
  receivers.set(kind, receiver);
  if (!stop) {
    const purchases = purchaseUpdatedListener((p) => {
      const key = family(p.productId);
      if (sheet === p.productId) sheet = null;
      if (key) receivers.get(key)?.purchase(p);
    });
    const errors = purchaseErrorListener((e) => {
      const id = e.productId || e.productIds?.[0] || sheet;
      const key = id && family(id);
      if (!key || (sheet && id !== sheet)) return;
      const code = e.code ?? 'unknown';
      if (storeErrorOutcome(code) !== 'ignore') sheet = null;
      receivers.get(key)?.error(code);
    });
    stop = () => {
      purchases.remove();
      errors.remove();
    };
  }
  return () => {
    if (receivers.get(kind) !== receiver) return;
    receivers.delete(kind);
    if (sheet && family(sheet) === kind) sheet = null;
    if (!receivers.size) {
      stop?.();
      stop = undefined;
    }
  };
}

export async function openBillingSheet(id: string, request: Parameters<typeof requestPurchase>[0]) {
  await connectBilling();
  if (sheet) throw new Error('billing_busy');
  sheet = id;
  try {
    await requestPurchase(request);
  } catch (e) {
    if (sheet === id) sheet = null;
    throw e;
  }
}

export async function billingOwned(kind: Family, restore = false, appleHeroes = false) {
  await connectBilling();
  if (restore) await restorePurchases();
  if (!appleHeroes)
    return (await getAvailablePurchases()).filter((p) => family(p.productId) === kind);
  // Apple's active-only list omits grace. Keep the newest signed transaction per
  // subscription plus every unfinished delivery, including interrupted purchases.
  const latest = new Map<string, Purchase>();
  for (const p of await getAvailablePurchases({ onlyIncludeActiveItemsIOS: false })) {
    if (family(p.productId) !== kind) continue;
    const id =
      ('originalTransactionIdentifierIOS' in p && p.originalTransactionIdentifierIOS) || p.id;
    const old = latest.get(id);
    if (!old || old.transactionDate < p.transactionDate) latest.set(id, p);
  }
  const owned = new Map([...latest.values()].map((p) => [p.id, p]));
  for (const p of await getPendingTransactionsIOS()) {
    if (family(p.productId) === kind) owned.set(p.id, p);
  }
  return [...owned.values()];
}
