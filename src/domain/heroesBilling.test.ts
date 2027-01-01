import { googleSubscriptionStatus } from './supportPurchase.ts';
import {
  heroesPlan,
  heroesBillingPlans,
  heroesAccessUntil,
  heroesPurchaseAction,
  heroesWindow,
  heroesStatus,
  type HeroesState,
} from './heroesBilling.ts';

const start = '2027-01-01T00:00:00Z';
const now = '2027-01-15T00:00:00Z';
const end = '2027-02-01T00:00:00Z';
const active: HeroesState = { status: 'active', paidUntil: end, graceUntil: null };

it('D108: all durations share access, independent of Support and gifts', () => {
  for (const plan of ['monthly', 'quarterly', 'yearly']) {
    expect(heroesPlan('apple', 'bibleheroes.' + plan, null)).toBe(plan);
    expect(heroesPlan('google', 'bibleheroes', plan)).toBe(plan);
  }
  expect(heroesPlan('apple', 'supporter.monthly.5', null)).toBeNull();
  expect(heroesPlan('apple', 'bibleheroes.weekly', null)).toBeNull();
  expect(heroesPlan('google', 'supporter', 'monthly')).toBeNull();
  expect(heroesPlan('google', 'bibleheroes', 'monthly-5')).toBeNull();
});

it('D108: cancellation is inclusive of paid time, grace ends on its own date', () => {
  for (const status of ['active', 'cancelled'] as const) {
    expect(heroesAccessUntil({ ...active, status }, now)).toBe(end);
    expect(heroesAccessUntil({ ...active, status }, end)).toBeNull();
  }
  expect(
    heroesAccessUntil({ status: 'grace_period', paidUntil: start, graceUntil: end }, now),
  ).toBe(end);
  expect(heroesAccessUntil({ ...active, status: 'grace_period' }, now)).toBeNull();
  for (const status of ['expired', 'on_hold', 'replaced', 'pending', 'refunded'] as const) {
    expect(heroesAccessUntil({ ...active, status }, now)).toBeNull();
  }
});

it('D108: expiry, withdrawal and recovery never grant an unverified gap', () => {
  expect(heroesWindow(active, start, null, now)).toEqual({ start, end });
  expect(heroesWindow(active, start, { end: start, stopped: true }, now)).toEqual({
    start: now,
    end,
  });
  expect(heroesWindow(active, start, { end: now, stopped: false }, now)).toEqual({
    start: now,
    end,
  });
  expect(heroesWindow(active, start, { end, stopped: false }, now)).toBeNull();
  expect(heroesWindow(active, end, null, now)).toBeNull();
  expect(heroesWindow(active, start, null, end)).toBeNull();
  expect(heroesWindow(active, start, null, now, false)).toEqual({ start: now, end });
  expect(heroesWindow(active, start, { end: start, stopped: false }, now, false)).toEqual({
    start: now,
    end,
  });
});

it('D108: a Play token changes immediately but the new duration starts on renewal', () => {
  const old = { plan: 'monthly' as const, paidUntil: end };
  expect(heroesBillingPlans('google', 'yearly', end, old, now)).toEqual({
    plan: 'monthly',
    next: 'yearly',
  });
  expect(heroesBillingPlans('google', 'yearly', '2028-02-01', old, end)).toEqual({
    plan: 'yearly',
    next: null,
  });
  expect(heroesBillingPlans('apple', 'monthly', end, null, now, 'quarterly')).toEqual({
    plan: 'monthly',
    next: 'quarterly',
  });
  expect(heroesBillingPlans('apple', 'monthly', end, null, now, 'monthly')).toEqual({
    plan: 'monthly',
    next: null,
  });
});

it('D108: a past token stays replaced and a refund needs a new order to grant access', () => {
  expect(heroesStatus('replaced', 'active', false)).toBe('replaced');
  expect(heroesStatus('refunded', 'active', true)).toBe('refunded');
  expect(heroesStatus('refunded', 'active', true, 'apple')).toBe('active');
  expect(heroesStatus('refunded', 'active', false)).toBe('active');
  expect(heroesStatus('on_hold', 'active', true)).toBe('active');
});

it('D108: no second store purchase, replace at next billing date only in the same store', () => {
  expect(heroesPurchaseAction('apple', [], now)).toBe('buy');
  const plan = { ...active, store: 'google' as const };
  expect(heroesPurchaseAction('google', [plan], now)).toBe('change');
  expect(heroesPurchaseAction('apple', [plan], now)).toBe('manage_other_store');
  expect(heroesPurchaseAction('apple', [plan], end)).toBe('buy');
  expect(heroesPurchaseAction('apple', [{ ...plan, status: 'on_hold' }], now)).toBe(
    'resolve_billing',
  );
});

it('D108: a paused Google subscription gives no access, like a hold', () => {
  const status = googleSubscriptionStatus('SUBSCRIPTION_STATE_PAUSED');
  expect(status).toBe('on_hold');
  expect(heroesAccessUntil({ status, paidUntil: end, graceUntil: null }, now)).toBeNull();
  // Resuming is an ordinary renewal: the store reports it active again.
  expect(heroesAccessUntil({ ...active, status: googleSubscriptionStatus('SUBSCRIPTION_STATE_ACTIVE') }, now)).toBe(end);
});
