import type { Result } from '../domain/result.ts';
import type { SimAction } from '../billing/simulated_store.ts';
import type { HeroesPlan, HeroesPurchase } from '../domain/heroesBilling.ts';
import type { StorePurchase, SupportStore } from '../domain/supportPurchase.ts';

/* D92: Google Play and the App Store behind the same small interface, so the rules
   (_shared/domain/supportPurchase.ts and process.ts) are written once and tests use fakes.
   docs/runbooks/support-setup.md, section 7. */

/** What the app (or a notice) gives us to look a purchase up with the store. */
export type Proof =
  | {
      store: 'google';
      purchaseToken: string;
      /** 'supporter' or a gift ID; null when a notice didn't say (a voided gift). */
      productId: string | null;
      /** A refund notice: also ask Google's Voided Purchases API. */
      checkVoided?: boolean;
    }
  | {
      store: 'apple';
      transactionId?: string;
      /** D108: from a guest, the full signed transaction, verified before its ID is used. */
      signedTransaction?: string;
      environment?: 'Production' | 'Sandbox';
    }
  /** D106, D108: the simulated store on non-production servers (billing/simulated_store.ts). */
  | { store: 'simulated'; platform: SupportStore; token: string; plan?: HeroesPlan; action?: SimAction };

export type LookupError =
  /** The store doesn't know this purchase (or it isn't for this app). */
  | 'not_found'
  /** Something we don't sell. */
  | 'unknown_product'
  /** The store couldn't be reached or refused our credentials: try again later. */
  | 'unavailable';

export type VerifiedPurchase = StorePurchase | HeroesPurchase;
export type Lookup = Result<VerifiedPurchase, LookupError>;

/** One store, asked by the server itself: never trust what the phone says. */
export interface PurchaseStore {
  readonly store: SupportStore;
  /** The purchase's current state, from the store. */
  lookup(proof: Proof): Promise<Lookup>;
  /**
   * What the store needs after we saved a purchase: Google acknowledges a new subscription
   * (also after a plan change) and consumes a gift so it can be bought again. Apple: nothing (the
   * app finishes the transaction). Throws when the store refused, so the caller answers an error.
   */
  confirm(purchase: VerifiedPurchase): Promise<void>;
  /** D108: the saved purchase ID a proof names, without asking the store (Apple's signed data). */
  identify?(proof: Proof): Promise<string | null>;
}

/** What a store notice asks us to look at again. Only a hint: the store is asked for the state. */
export type NoticeHint = { kind: 'lookup'; proof: Proof; eventId?: string } | { kind: 'ignore' };

export type NoticeError = 'forged' | 'invalid';

/** Reads a store's notice and proves it comes from that store (Google: OIDC; Apple: signed chain). */
export interface NoticeReader {
  readonly store: SupportStore;
  read(req: Request): Promise<Result<NoticeHint, NoticeError>>;
}
