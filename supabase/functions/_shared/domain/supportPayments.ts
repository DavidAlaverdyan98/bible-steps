// GENERATED – do not edit. Copied from src/domain/supportPayments.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import type { SupportStatus } from './support.ts';
import { amountOf } from './supportOffers.ts';
import {
  GOOGLE_SUBSCRIPTION_ID,
  statusCounts,
  type PurchaseStatus,
  type SupportStore,
} from './supportPurchase.ts';
import { localDateFor, type LocalDate } from './time.ts';

/**
 * D92: the app's side of real payments. The store takes the money; only `verify-support` decides
 * what it gives. These rules say what the app does with each store answer.
 */

/** What the server says about the signed-in user (get_support_status / verify-support). */
export type SupportSummary = {
  isSupporter: boolean;
  store: SupportStore | null;
  planId: string | null;
  isCancelled: boolean;
  paidUntil: string | null;
  lamps: readonly string[];
  badgeVisible: boolean;
};

export type SupportView = {
  status: SupportStatus;
  plan: { amount: number; store: SupportStore } | null;
  collected: readonly string[];
  /** Active: the next paid period starts (and its lamp arrives) on this day. */
  nextLampOn: LocalDate | null;
  /** Cancelled: support ends on this day. */
  endsOn: LocalDate | null;
  badgeVisible: boolean;
};

/**
 * The server's summary as the screens show it. Collected lamps always stay. Someone with lamps
 * but no running plan had support that ended; without lamps they never had monthly support.
 */
export function supportView(s: SupportSummary, timeZone: string): SupportView {
  const day = s.paidUntil ? localDateFor(s.paidUntil, timeZone) : null;
  const productId = s.store === 'google' ? GOOGLE_SUBSCRIPTION_ID : s.planId;
  const amount =
    s.isSupporter && s.store && productId ? amountOf(s.store, productId, s.planId) : null;
  if (!s.isSupporter || !s.store) {
    return {
      status: s.lamps.length > 0 ? 'ended' : 'none',
      plan: null,
      collected: s.lamps,
      nextLampOn: null,
      endsOn: null,
      badgeVisible: s.badgeVisible,
    };
  }
  return {
    status: s.isCancelled ? 'cancelled' : 'active',
    plan: amount === null ? null : { amount, store: s.store },
    collected: s.lamps,
    nextLampOn: s.isCancelled ? null : day,
    endsOn: s.isCancelled ? day : null,
    badgeVisible: s.badgeVisible,
  };
}

/** The lamp a purchase gave: the one in `after` that wasn't in `before`, if any. */
export function newLamp(before: readonly string[], after: readonly string[]): string | null {
  return after.find((id) => !before.includes(id)) ?? null;
}

/** How a store's purchase error ends for the person. `ignore`: the first purchase still runs. */
export type StoreErrorOutcome = 'cancelled' | 'pending' | 'offline' | 'failed' | 'owned' | 'ignore';

export function storeErrorOutcome(code: string): StoreErrorOutcome {
  switch (code) {
    case 'user-cancelled':
      return 'cancelled';
    case 'deferred-payment':
    case 'pending':
      return 'pending';
    case 'network-error':
    case 'service-timeout':
    case 'service-disconnected':
    case 'connection-closed':
      return 'offline';
    // Already bought (also on another phone or account): check it with the server instead.
    case 'already-owned':
      return 'owned';
    case 'purchase-in-progress':
      return 'ignore';
    default:
      return 'failed';
  }
}

/** What the server answered for one purchase. */
export type VerifyOutcome =
  | 'saved'
  /** Saved, but the store says it is over (expired, refunded, replaced, on hold): no thank-you. */
  | 'ended'
  | 'pending'
  | 'offline'
  | 'other_account'
  | 'not_ours'
  | 'not_available'
  | 'failed';

/**
 * Finish the purchase in the store (iOS finish, Google acknowledge or consume) only after the
 * server saved it as paid. Anything else leaves it open, so the store keeps it and the app checks
 * it again the next time it opens: nobody pays and gets nothing. A pending payment is never
 * finished: it gives nothing until the store says it is paid.
 */
export function shouldFinish(outcome: VerifyOutcome): boolean {
  return outcome === 'saved' || outcome === 'ended';
}

/**
 * The server saved the purchase with this status. Only a paid, running one gives the thank-you;
 * a pending one stays open in the store until it is paid.
 */
export function savedOutcome(status: PurchaseStatus): VerifyOutcome {
  if (status === 'pending') return 'pending';
  return statusCounts(status) ? 'saved' : 'ended';
}

/** A store purchase waiting for payment is not sent to the server at all. */
export function shouldVerify(state: 'pending' | 'purchased' | 'unknown'): boolean {
  return state === 'purchased';
}

/** Google Play Billing's subscription replacement modes (expo-iap's names). */
export type GoogleReplacementMode =
  | 'with-time-proration'
  | 'charge-prorated-price'
  | 'charge-full-price'
  | 'without-proration'
  | 'deferred'
  | 'keep-existing';

/**
 * All 8 monthly amounts are base plans of one Google subscription ("supporter"). For a change
 * between base plans of the same subscription Google allows only these two modes.
 */
export const GOOGLE_BASE_PLAN_MODES: readonly GoogleReplacementMode[] = [
  'charge-full-price',
  'without-proration',
];

/**
 * D92: changing the monthly amount on Google. The new plan replaces the old one at once; the
 * paid-until date stays, and the new amount is charged from the next payment. Nobody pays twice.
 */
export const GOOGLE_PLAN_CHANGE_MODE: GoogleReplacementMode = 'without-proration';

export function googleAllowsMode(mode: GoogleReplacementMode): boolean {
  return GOOGLE_BASE_PLAN_MODES.includes(mode);
}
