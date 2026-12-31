import type { SupportStatus } from '@/domain/support.ts';
import type { PurchaseKind, SupportStore } from '@/domain/supportPurchase.ts';
import type { LocalDate } from '@/domain/time.ts';
import type { LampStyleId } from '@/ui/hero/lampStyles';

/** D92: what the app knows about the signed-in user's support. Nobody else ever sees the amount. */
export type SupportInfo = {
  status: SupportStatus;
  /** Monthly support: the amount the user chose and the store it runs through. Null without a running plan. */
  plan: { amount: number; currency: string; store: SupportStore } | null;
  /** Lamps collected, oldest first (month 1 first). The original is always theirs and not listed. */
  collected: readonly LampStyleId[];
  /** Active: when the next lamp arrives. */
  nextLampOn: LocalDate | null;
  /** Cancelled, still in the paid period: the day support ends. */
  endsOn: LocalDate | null;
  /** "Show my badge to others" (off by default). The user always sees their own badge. */
  badgeVisible: boolean;
};

/** One amount the store sells, with the store's own price text (never typed into our code). */
export type SupportOffer = {
  kind: PurchaseKind;
  amount: number;
  /** The full price as the store wrote it ("$3.00"). */
  price: string;
  /** The same price, short, for the amount tiles ("$3"). */
  label: string;
};

export type SupportOffers =
  | { state: 'loading' }
  | { state: 'offline' }
  /** The store can't sell here now (not signed in to the store, region, store switched off). */
  | { state: 'unavailable' }
  | { state: 'ready'; monthly: readonly SupportOffer[]; once: readonly SupportOffer[] };

/** D92: whether the store sells at least one amount here (the Support card shows only then). */
export function hasOffers(offers: SupportOffers): boolean {
  return offers.state === 'ready' && offers.monthly.length + offers.once.length > 0;
}

export type PurchaseError =
  /** The person closed the store's payment sheet: nothing was paid. */
  | 'cancelled'
  /** The store hasn't been paid yet (cash, bank transfer): nothing is given until it is. */
  | 'pending'
  | 'failed'
  | 'offline'
  /** The store purchase belongs to another Bible Steps account. */
  | 'other_account'
  /** Paid, but the server couldn't save it yet: it is checked again at the next start. */
  | 'unconfirmed';

/** After `verify-support` confirmed it: what the thank-you screen shows. */
export type PurchaseDone = { kind: PurchaseKind; lamp: LampStyleId | null };

export type PurchaseResult =
  { ok: true; value: PurchaseDone } | { ok: false; error: PurchaseError };

export type RestoreResult = 'restored' | 'nothing' | 'offline' | 'failed';

/**
 * D92: the one interface the screens use for support data: the real store and server
 * (`appSupport.ts`), or in development builds the test payment source (`fakeSupportSource.ts`).
 */
export type SupportSource = {
  /** A React hook: the current support info, re-rendering when it changes. */
  useInfo: () => SupportInfo;
  setBadgeVisible: (visible: boolean) => void;
  /** A React hook: what this phone's store sells, with its prices. */
  useOffers: () => SupportOffers;
  /** Ask the store for prices again (after offline). */
  reloadOffers: () => void;
  /** Pay for one offer; resolves only after the server confirmed it, or with the reason it didn't. */
  buy: (offer: SupportOffer) => Promise<PurchaseResult>;
  /** "Restore purchases": ask the store for this person's purchases and send them to the server. */
  restore: () => Promise<RestoreResult>;
  /**
   * "Manage or cancel": the store's own page for the plan, in the store it was bought in. False if
   * it couldn't open (the screen says so).
   */
  manage: (store: SupportStore) => Promise<boolean>;
};

/** Not a supporter: what everyone without an account, or with the flag off, has. */
export const NO_SUPPORT: SupportInfo = {
  status: 'none',
  plan: null,
  collected: [],
  nextLampOn: null,
  endsOn: null,
  badgeVisible: false,
};
