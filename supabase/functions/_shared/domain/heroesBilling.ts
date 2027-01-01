// GENERATED – do not edit. Copied from src/domain/heroesBilling.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import type { PurchaseStatus, StorePurchase, SupportStore } from './supportPurchase.ts';

export const HEROES_GOOGLE_ID = 'bibleheroes';
export const HEROES_PLANS = ['monthly', 'quarterly', 'yearly'] as const;
export type HeroesPlan = (typeof HEROES_PLANS)[number];
export const HEROES_APPLE_IDS = HEROES_PLANS.map((plan) => `bibleheroes.${plan}`);

export function heroesPlan(
  store: SupportStore,
  id: string,
  base: string | null,
): HeroesPlan | null {
  return (
    HEROES_PLANS.find((plan) =>
      store === 'apple' ? id === `bibleheroes.${plan}` : id === HEROES_GOOGLE_ID && base === plan,
    ) ?? null
  );
}

export type HeroesState = {
  status: PurchaseStatus;
  paidUntil: string | null;
  graceUntil: string | null;
};

export type HeroesPurchase = Omit<StorePurchase, 'kind' | 'planId'> &
  HeroesState & {
    kind: 'heroes';
    planId: HeroesPlan;
    renews: boolean;
    renewalPlan?: HeroesPlan | null;
    revokedAt?: string | null;
  };

/** The next price and duration apply at renewal even when Play issues a token now. */
export function heroesBillingPlans(
  store: SupportStore,
  plan: HeroesPlan,
  paidUntil: string | null,
  previous: { plan: HeroesPlan; paidUntil: string } | null,
  now: string,
  renewalPlan?: HeroesPlan | null,
) {
  if (
    store === 'google' &&
    previous &&
    previous.plan !== plan &&
    paidUntil &&
    Date.parse(previous.paidUntil) === Date.parse(paidUntil) &&
    Date.parse(paidUntil) > Date.parse(now)
  ) {
    return { plan: previous.plan, next: plan };
  }
  return { plan, next: renewalPlan && renewalPlan !== plan ? renewalPlan : null };
}

/** D108: online access only. Offline permissions must also be capped by paidUntil. */
export function heroesAccessUntil(state: HeroesState, now: string): string | null {
  const end =
    state.status === 'grace_period'
      ? state.graceUntil
      : state.status === 'active' || state.status === 'cancelled'
        ? state.paidUntil
        : null;
  return end && Date.parse(end) > Date.parse(now) ? end : null;
}

export function heroesPurchaseAction(
  store: SupportStore,
  plans: readonly (HeroesState & { store: SupportStore })[],
  now: string,
) {
  const active = plans.filter((p) => heroesAccessUntil(p, now));
  if (active.some((p) => p.store !== store)) return 'manage_other_store';
  if (plans.some((p) => p.status === 'on_hold' || p.status === 'pending')) return 'resolve_billing';
  return active.length ? 'change' : 'buy';
}

/** Apple can reverse a refund. A Play void survives ordinary status checks. */
export function heroesStatus(
  previous: PurchaseStatus | null,
  next: PurchaseStatus,
  sameOrder: boolean,
  store: SupportStore = 'google',
) {
  if (previous === 'replaced' || (store === 'google' && previous === 'refunded' && sameOrder))
    return previous;
  return next;
}

/** D108: append only newly verified time, never fill a suspension from the original start. */
export function heroesWindow(
  state: HeroesState,
  storeStart: string,
  previous: { end: string; stopped: boolean } | null,
  now: string,
  exact = true,
): { start: string; end: string } | null {
  const end = heroesAccessUntil(state, now);
  if (!end || Date.parse(storeStart) > Date.parse(now)) return null;
  const gap = !exact && (!previous || Date.parse(previous.end) < Date.parse(now));
  const lower = previous?.stopped || gap ? now : previous?.end;
  const start = lower && Date.parse(lower) > Date.parse(storeStart) ? lower : storeStart;
  return Date.parse(start) < Date.parse(end) ? { start, end } : null;
}
