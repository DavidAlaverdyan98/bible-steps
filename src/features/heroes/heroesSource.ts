import type { HeroesProof } from '@/api/heroesApi';
import type { HeroesPlan, HeroesState } from '@/domain/heroesBilling.ts';
import type { VerifyOutcome } from '@/domain/supportPayments.ts';
import type { SupportStore } from '@/domain/supportPurchase.ts';

/* D108: one interface for this phone's store (expo-iap) and, in development and preview builds,
   the simulated store (D106). Screens never call a store directly. */

/** One plan the store sells here, with the store's own price text and numbers. */
export type HeroesOffer = {
  plan: HeroesPlan;
  /** The full price as the store wrote it ("$1.99"). */
  price: string;
  /** For the yearly saving only (same currency). Null when the store gave no number. */
  amount: { price: number; currency: string } | null;
  /** Store product and (Google) base plan and offer token. */
  productId: string;
  basePlan: string | null;
  offerToken?: string;
};

export type HeroesOffers =
  | { state: 'loading' }
  | { state: 'offline' }
  | { state: 'unavailable' }
  | { state: 'ready'; offers: HeroesOffer[] };

export type HeroesBuyStart =
  | 'requested'
  | 'unavailable'
  /** The running plan is in the other store: manage it there. */
  | 'manage_other_store'
  /** A payment problem is open in the store. */
  | 'resolve_billing'
  /** The store already has a purchase: restore it. */
  | 'restore'
  | 'failed';

export type HeroesSource = {
  readonly kind: 'store' | 'simulated';
  readonly store: SupportStore;
  offers(): Promise<HeroesOffers>;
  /** Opens the store's payment sheet; the purchase arrives through `start`'s `onProof`. */
  buy(
    offer: HeroesOffer,
    snapshot: { plans: (HeroesState & { store: SupportStore })[]; now: string },
  ): Promise<HeroesBuyStart>;
  /** The purchases the store has for this person now; `restore` asks the store to refresh. */
  proofs(restore: boolean): Promise<HeroesProof[]>;
  /** Listens for store purchases; returns the function that stops listening. */
  start(
    onProof: (proof: HeroesProof) => Promise<VerifyOutcome>,
    onError: (code: string) => void,
  ): () => void;
  /** The store's own page to change or cancel the plan. */
  manage(): Promise<boolean>;
};
