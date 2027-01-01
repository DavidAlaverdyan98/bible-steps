// GENERATED – do not edit. Copied from src/domain/heroesOffers.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { HEROES_PLANS, type HeroesPlan } from './heroesBilling.ts';

/* D108: the paywall's numbers. Prices always come from the store's offers; this only compares them. */

const MONTHS: Record<HeroesPlan, number> = { monthly: 1, quarterly: 3, yearly: 12 };

export function heroesPlanMonths(plan: HeroesPlan): number {
  return MONTHS[plan];
}

type Price = { price: number; currency: string } | null;

/**
 * D108: the yearly saving in whole percent against twelve monthly payments in the same currency,
 * rounded down. Null when there is no positive saving or the prices can't be compared.
 */
export function heroesYearlySavings(monthly: Price, yearly: Price): number | null {
  if (!monthly || !yearly || monthly.currency !== yearly.currency) return null;
  if (!(monthly.price > 0) || !(yearly.price > 0)) return null;
  const twelve = monthly.price * 12;
  if (yearly.price >= twelve) return null;
  const percent = Math.floor(((twelve - yearly.price) / twelve) * 100 + 1e-9);
  return percent >= 1 ? percent : null;
}

/** D108: monthly first (it is selected first), then three months, then a year. */
export function sortHeroesOffers<T extends { plan: HeroesPlan }>(offers: readonly T[]): T[] {
  return [...offers].sort((a, b) => HEROES_PLANS.indexOf(a.plan) - HEROES_PLANS.indexOf(b.plan));
}
