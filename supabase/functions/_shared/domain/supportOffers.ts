// GENERATED – do not edit. Copied from src/domain/supportOffers.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { isActiveSupporter, type SupportStatus } from './support.ts';
import {
  APPLE_SUBSCRIPTIONS,
  GIFT_PRODUCTS,
  GOOGLE_BASE_PLANS,
  GOOGLE_SUBSCRIPTION_ID,
  type PurchaseKind,
  type SupportStore,
} from './supportPurchase.ts';

/**
 * D92: what the support screen offers (docs/sketches/support/screens/Support*.png). The amounts
 * only pick products; the price shown is always the store's own text.
 */

/** Monthly amounts shown first; "More amounts" adds the larger ones. */
export const MONTHLY_AMOUNTS = [1, 3, 5, 10] as const;
export const MORE_MONTHLY_AMOUNTS = [50, 100, 300, 500] as const;
export const ONCE_AMOUNTS = [10, 30, 50, 100, 500, 999.99] as const;
/** The amount chosen when the screen opens. */
export const DEFAULT_AMOUNT: Record<PurchaseKind, number> = { monthly: 3, once: 30 };
/** From this amount on (either kind) the app asks once more before paying. */
export const CONFIRM_FROM = 50;

export function needsConfirmation(amount: number): boolean {
  return amount >= CONFIRM_FROM;
}

/** Every amount of one kind, in screen order. */
export function amountsFor(kind: PurchaseKind): readonly number[] {
  return kind === 'monthly' ? [...MONTHLY_AMOUNTS, ...MORE_MONTHLY_AMOUNTS] : ONCE_AMOUNTS;
}

/** A store product for one amount. Google names the subscription and its base plan apart. */
export type OfferRef = {
  kind: PurchaseKind;
  amount: number;
  productId: string;
  basePlanId: string | null;
};

const giftId = (amount: number) => `gift_${String(amount).replace('.', '_')}`;

/** The product for an amount, or null for an amount we don't sell. */
export function offerRef(store: SupportStore, kind: PurchaseKind, amount: number): OfferRef | null {
  if (!amountsFor(kind).includes(amount)) return null;
  if (kind === 'once') {
    const productId = giftId(amount);
    return (GIFT_PRODUCTS as readonly string[]).includes(productId)
      ? { kind, amount, productId, basePlanId: null }
      : null;
  }
  if (store === 'google') {
    const basePlanId = `monthly-${amount}`;
    return (GOOGLE_BASE_PLANS as readonly string[]).includes(basePlanId)
      ? { kind, amount, productId: GOOGLE_SUBSCRIPTION_ID, basePlanId }
      : null;
  }
  const productId = `supporter.monthly.${amount}`;
  return APPLE_SUBSCRIPTIONS.includes(productId)
    ? { kind, amount, productId, basePlanId: null }
    : null;
}

/** The amount a saved product or plan stands for (the reverse of `offerRef`), or null. */
export function amountOf(
  store: SupportStore,
  productId: string,
  basePlanId: string | null,
): number | null {
  for (const kind of ['monthly', 'once'] as const) {
    for (const amount of amountsFor(kind)) {
      const ref = offerRef(store, kind, amount);
      if (!ref || ref.productId !== productId) continue;
      if (store === 'google' && kind === 'monthly' && ref.basePlanId !== basePlanId) continue;
      return amount;
    }
  }
  return null;
}

/**
 * The short form of a store price for the amount tiles: a zero fraction is dropped ("$3.00" →
 * "$3", "3,00 €" → "3 €"); any other price is kept as the store wrote it.
 */
export function shortPrice(price: string): string {
  return price.replace(/[.,]00(?=\D*$)/, '');
}

/** Which store sells on this phone: Google Play on Android, the App Store on iPhone and iPad. */
export function storeForPlatform(os: string): SupportStore | null {
  if (os === 'android') return 'google';
  if (os === 'ios') return 'apple';
  return null;
}

/**
 * What the monthly button does for an amount. `buy`: no running plan. `change`: another amount of
 * the plan running in this phone's store (it replaces the plan, nobody pays twice). `current`:
 * the plan already running. `other_store`: support runs through the other store; this phone
 * offers no monthly purchase.
 */
export type MonthlyAction = 'buy' | 'change' | 'current' | 'other_store';

export function monthlyAction(input: {
  status: SupportStatus;
  plan: { store: SupportStore; amount: number } | null;
  phoneStore: SupportStore;
  amount: number;
}): MonthlyAction {
  const { status, plan, phoneStore, amount } = input;
  if (!isActiveSupporter(status) || plan === null) return 'buy';
  if (plan.store !== phoneStore) return 'other_store';
  return plan.amount === amount ? 'current' : 'change';
}

/**
 * When a new monthly amount starts, which is what the screen says (D92):
 * - Google: all amounts are base plans of one subscription; the new amount is charged from the
 *   next payment.
 * - Apple: a higher amount starts now, and Apple refunds the unused part of the current month; a
 *   lower amount starts at the next renewal.
 */
export type PlanChange = 'next_payment' | 'now_refund' | 'next_renewal';
export const PLAN_CHANGES: readonly PlanChange[] = ['next_payment', 'now_refund', 'next_renewal'];

export function planChange(store: SupportStore, from: number, to: number): PlanChange {
  if (store === 'google') return 'next_payment';
  return to > from ? 'now_refund' : 'next_renewal';
}
