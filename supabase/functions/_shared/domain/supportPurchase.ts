// GENERATED – do not edit. Copied from src/domain/supportPurchase.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { err, ok, type Result } from './result.ts';

/**
 * D92: the rules for store purchases, written once for Google Play and the App Store. The Edge
 * Functions turn each store's answer into a `StorePurchase`, then these functions decide who owns
 * it, whether it counts, which period was paid and which lamp it gives. Times are ISO strings.
 * Setup and store fields: docs/runbooks/support-setup.md.
 */

export type SupportStore = 'google' | 'apple';
export type PurchaseKind = 'monthly' | 'once';

/** Mirrors `support_purchases.status` (supabase/migrations/20261224120000_support_purchases.sql). */
export type PurchaseStatus =
  | 'active'
  | 'cancelled'
  | 'grace_period'
  | 'on_hold'
  | 'expired'
  | 'refunded'
  | 'replaced'
  | 'pending';

/** The supporter lamps in the order they are given: LAMP_STYLES without "original" (checked by a test). */
export const SUPPORTER_LAMP_IDS = [
  'pomegranate',
  'apricot',
  'sevan',
  'stone',
  'stars',
  'olive',
] as const;

/** Google: one subscription with one base plan per amount; gifts are one-time products. */
export const GOOGLE_SUBSCRIPTION_ID = 'supporter';
export const GOOGLE_BASE_PLANS = [
  'monthly-1',
  'monthly-3',
  'monthly-5',
  'monthly-10',
  'monthly-50',
  'monthly-100',
  'monthly-300',
  'monthly-500',
] as const;
/** Apple: one subscription group, one product per amount. */
export const APPLE_SUBSCRIPTIONS = GOOGLE_BASE_PLANS.map((p) => `supporter.monthly.${p.slice(8)}`);
/** The same gift IDs in both stores. */
export const GIFT_PRODUCTS = [
  'gift_10',
  'gift_30',
  'gift_50',
  'gift_100',
  'gift_500',
  'gift_999_99',
] as const;

export type ProductInfo = { kind: PurchaseKind; productId: string; planId: string | null };

/**
 * What a store product is, or null for anything we don't sell. Google names the base plan
 * separately; Apple's plan is the product itself.
 */
export function classifyProduct(
  store: SupportStore,
  productId: string,
  basePlanId: string | null,
): ProductInfo | null {
  if ((GIFT_PRODUCTS as readonly string[]).includes(productId)) {
    return { kind: 'once', productId, planId: null };
  }
  if (store === 'google') {
    if (productId !== GOOGLE_SUBSCRIPTION_ID || basePlanId === null) return null;
    return (GOOGLE_BASE_PLANS as readonly string[]).includes(basePlanId)
      ? { kind: 'monthly', productId, planId: basePlanId }
      : null;
  }
  return APPLE_SUBSCRIPTIONS.includes(productId)
    ? { kind: 'monthly', productId, planId: productId }
    : null;
}

/**
 * One purchase as the store reports it now, in the same shape for both stores. `period` is the
 * paid period the store names: exact for Apple (each payment is a transaction); for Google only
 * the subscription's start and the current expiry are known, so `paidPeriod` works it out.
 */
export type StorePurchase = {
  store: SupportStore;
  /** Google purchase token; Apple original transaction ID (monthly) or transaction ID (gift). */
  storePurchaseId: string;
  /** The latest payment's order ID (Google) or transaction ID (Apple). */
  orderId: string | null;
  /** Our user ID the app attached (Google obfuscatedExternalAccountId, Apple appAccountToken). */
  accountId: string | null;
  isTest: boolean;
  kind: PurchaseKind;
  productId: string;
  planId: string | null;
  status: PurchaseStatus;
  /** Monthly: when the paid time (or grace period) ends. Gifts: null. */
  paidUntil: string | null;
  period: { start: string; end: string; exact: boolean } | null;
  /** Google plan change: the purchase token this one replaces (linkedPurchaseToken). */
  replacesStorePurchaseId: string | null;
  /** Google: the purchase still needs to be acknowledged (subscriptions) or consumed (gifts). */
  needsAcknowledge: boolean;
  needsConsume: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The account ID the store returned, if it is one of ours (a UUID, never an email). */
export function normaliseAccountId(value: string | null | undefined): string | null {
  return typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null;
}

export type ClaimInput = {
  /** The user asking (verify-support), or null for a store notice. */
  caller: string | null;
  /** Who the purchase is already saved for, if it is saved. */
  savedOwner: string | null;
  /** The account ID inside the purchase (normalised). */
  accountId: string | null;
  /** Whether that account still exists (false after it was deleted). */
  accountExists: boolean;
};

export type ClaimError = 'other_user' | 'no_owner';

/**
 * D92: who a purchase belongs to. A saved purchase keeps its owner. A new one goes to the account
 * the app tied it to; if that account was deleted while the person kept paying, the next account
 * that restores it gets it. A notice never creates a purchase for nobody.
 */
export function claimOwner({
  caller,
  savedOwner,
  accountId,
  accountExists,
}: ClaimInput): Result<string, ClaimError> {
  if (savedOwner !== null) {
    return caller === null || caller === savedOwner ? ok(savedOwner) : err('other_user');
  }
  if (caller === null) {
    return accountId !== null && accountExists ? ok(accountId) : err('no_owner');
  }
  if (accountId === null || accountId === caller || !accountExists) return ok(caller);
  return err('other_user');
}

/** A monthly purchase in this state shows the badge (until paidUntil). */
export function statusCounts(status: PurchaseStatus): boolean {
  return status === 'active' || status === 'cancelled' || status === 'grace_period';
}

/** D92: whether a purchase makes its owner a supporter at `now`. Test purchases only where allowed. */
export function countsAsSupport(
  p: { kind: PurchaseKind; status: PurchaseStatus; paidUntil: string | null; isTest: boolean },
  now: string,
  testsCount: boolean,
): boolean {
  return (
    p.kind === 'monthly' &&
    statusCounts(p.status) &&
    p.paidUntil !== null &&
    Date.parse(p.paidUntil) > Date.parse(now) &&
    (!p.isTest || testsCount)
  );
}

/** One calendar month before `iso` (the length of every plan). */
export function monthBefore(iso: string): string {
  const d = new Date(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 1);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.toISOString();
}

/**
 * The paid period behind the store's current answer. Apple names it exactly. For Google, a renewal
 * starts where the saved paid-until ended; otherwise (a first purchase or a plan change) the period
 * runs from the later of the subscription's start and one month before its expiry.
 */
export function paidPeriod(
  p: Pick<StorePurchase, 'period'>,
  savedPaidUntil: string | null,
): { start: string; end: string } | null {
  if (p.period === null) return null;
  const { start, end, exact } = p.period;
  if (exact) return { start, end };
  const endMs = Date.parse(end);
  if (savedPaidUntil !== null) {
    const saved = Date.parse(savedPaidUntil);
    if (saved < endMs && saved >= Date.parse(start)) return { start: savedPaidUntil, end };
  }
  const fromExpiry = monthBefore(end);
  return { start: Date.parse(fromExpiry) > Date.parse(start) ? fromExpiry : start, end };
}

export type LampDecision =
  | { give: false; reason: 'not_paid' | 'test' | 'already_covered' }
  | { give: true; lampId: string | null };

/**
 * D92: one lamp per paid period. A period gives a lamp only if it is paid (active or cancelled,
 * not a test where tests don't count) and starts on or after the end of the last period that gave
 * this user a lamp, in either store: so plan changes, upgrades and paying in both stores never give
 * extra lamps, and the same notice twice changes nothing. The lamp is the next one in
 * SUPPORTER_LAMP_IDS the user hasn't collected; null means none is left (recorded, not an error).
 */
export function decideLamp(input: {
  status: PurchaseStatus;
  isTest: boolean;
  testsCount: boolean;
  period: { start: string; end: string } | null;
  lastLampEnd: string | null;
  collected: readonly string[];
  now: string;
}): LampDecision {
  const { status, period, lastLampEnd } = input;
  if ((status !== 'active' && status !== 'cancelled') || period === null) {
    return { give: false, reason: 'not_paid' };
  }
  if (Date.parse(period.end) <= Date.parse(input.now)) return { give: false, reason: 'not_paid' };
  if (input.isTest && !input.testsCount) return { give: false, reason: 'test' };
  if (lastLampEnd !== null && Date.parse(period.start) < Date.parse(lastLampEnd)) {
    return { give: false, reason: 'already_covered' };
  }
  return { give: true, lampId: nextLamp(input.collected) };
}

/** The first supporter lamp not yet collected, or null when all are. */
export function nextLamp(collected: readonly string[]): string | null {
  return SUPPORTER_LAMP_IDS.find((id) => !collected.includes(id)) ?? null;
}

// ---------------------------------------------------------------------------------------------
// Store states → our status.

/** Google subscriptionsv2 `subscriptionState`. */
export function googleSubscriptionStatus(state: string): PurchaseStatus {
  switch (state) {
    case 'SUBSCRIPTION_STATE_ACTIVE':
      return 'active';
    case 'SUBSCRIPTION_STATE_CANCELED':
      return 'cancelled';
    case 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD':
      return 'grace_period';
    case 'SUBSCRIPTION_STATE_ON_HOLD':
    case 'SUBSCRIPTION_STATE_PAUSED':
      return 'on_hold';
    case 'SUBSCRIPTION_STATE_PENDING':
      return 'pending';
    default:
      // EXPIRED, PENDING_PURCHASE_CANCELED and anything new: no support.
      return 'expired';
  }
}

/** Google purchases.products `purchaseState`: 0 purchased, 1 cancelled (refunded), 2 pending. */
export function googleGiftStatus(purchaseState: number): PurchaseStatus {
  if (purchaseState === 0) return 'active';
  if (purchaseState === 2) return 'pending';
  return 'refunded';
}

/**
 * Apple subscription status (Get All Subscription Statuses): 1 active, 2 expired, 3 billing
 * retry, 4 grace period, 5 revoked. A revoked or refunded latest transaction is a refund unless it
 * was only upgraded (an upgrade is not a refund). Auto-renew off makes an active plan cancelled.
 */
export function appleSubscriptionStatus(input: {
  status: number;
  autoRenew: boolean;
  revoked: boolean;
  upgraded: boolean;
}): PurchaseStatus {
  if (input.revoked && !input.upgraded) return 'refunded';
  switch (input.status) {
    case 1:
      return input.autoRenew ? 'active' : 'cancelled';
    case 3:
      return 'on_hold';
    case 4:
      return 'grace_period';
    case 5:
      return input.upgraded ? 'replaced' : 'refunded';
    default:
      return 'expired';
  }
}
