import type { PurchaseProof } from '@/api/supportApi';
import type { OfferRef } from '@/domain/supportOffers.ts';
import type { GoogleReplacementMode } from '@/domain/supportPayments.ts';
import type { PurchaseKind, SupportStore } from '@/domain/supportPurchase.ts';

import type { SupportOffer } from './supportSource';

/**
 * D92: the one interface to a phone's store (Google Play or the App Store). The real one wraps
 * expo-iap (`iapPort.ts`); tests use a fake. It knows nothing about our server.
 */

/** One store purchase, as the phone's store reports it. */
export type StorePurchase = {
  kind: PurchaseKind;
  productId: string;
  /** Google: the base plan. Apple: null (the plan is the product). */
  basePlanId: string | null;
  state: 'pending' | 'purchased' | 'unknown';
  /** What verify-support needs. Null if the store gave no token (it can't be checked). */
  proof: PurchaseProof | null;
  /** The store's own object, handed back to `finish`. */
  raw: unknown;
};

export type StoreOffers =
  { ok: true; offers: SupportOffer[] } | { ok: false; error: 'offline' | 'unavailable' };

/** A store error: its code (expo-iap ErrorCode values, e.g. 'user-cancelled'). */
export class StoreError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export type StorePort = {
  store: SupportStore;
  /** Prices for every amount, as the store writes them. */
  offers(): Promise<StoreOffers>;
  /**
   * Opens the store's payment sheet. The outcome arrives through `listen`; rejects with a
   * `StoreError` when the store refuses at once. `replaces`: Google plan change, the running
   * plan's token and the replacement mode.
   */
  buy(request: {
    ref: OfferRef;
    accountId: string;
    replaces: { token: string; mode: GoogleReplacementMode } | null;
  }): Promise<void>;
  /** Every purchase update and purchase error, also ones that finish after the app reopened. */
  listen(
    onPurchase: (purchase: StorePurchase) => void,
    onError: (error: StoreError) => void,
  ): () => void;
  /** iOS: finish the transaction; Google: acknowledge, or consume a gift so it can be bought again. */
  finish(purchase: StorePurchase): Promise<void>;
  /** What the store says this person owns now (active plans, unfinished gifts). */
  owned(): Promise<StorePurchase[]>;
  /** "Restore purchases": on iPhone this asks the App Store to sync (it may ask to sign in). */
  restore(): Promise<void>;
  /** Opens this store's own page to change or cancel the plan. */
  manage(): Promise<void>;
};
