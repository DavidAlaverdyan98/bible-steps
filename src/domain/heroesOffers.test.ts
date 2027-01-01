import { heroesPlanMonths, heroesYearlySavings, sortHeroesOffers } from './heroesOffers.ts';

it('D108: yearly savings compare with twelve monthly payments in the same currency', () => {
  expect(heroesYearlySavings({ price: 1.99, currency: 'USD' }, { price: 15.99, currency: 'USD' })).toBe(33);
  // Rounded down, and under 1% is no saving worth showing.
  expect(heroesYearlySavings({ price: 1, currency: 'USD' }, { price: 11.9, currency: 'USD' })).toBeNull();
});

it('D108: no savings line when there is none, or it cannot be compared', () => {
  expect(heroesYearlySavings({ price: 1.99, currency: 'USD' }, { price: 23.88, currency: 'USD' })).toBeNull();
  expect(heroesYearlySavings({ price: 1.99, currency: 'USD' }, { price: 30, currency: 'USD' })).toBeNull();
  expect(heroesYearlySavings({ price: 1.99, currency: 'USD' }, { price: 15.99, currency: 'AMD' })).toBeNull();
  expect(heroesYearlySavings(null, { price: 15.99, currency: 'USD' })).toBeNull();
  expect(heroesYearlySavings({ price: 0, currency: 'USD' }, { price: 15.99, currency: 'USD' })).toBeNull();
});

it('D108: monthly is listed (and selected) first, then three months, then a year', () => {
  const offers = [{ plan: 'yearly' as const }, { plan: 'monthly' as const }, { plan: 'quarterly' as const }];
  expect(sortHeroesOffers(offers).map((o) => o.plan)).toEqual(['monthly', 'quarterly', 'yearly']);
  expect([heroesPlanMonths('monthly'), heroesPlanMonths('quarterly'), heroesPlanMonths('yearly')]).toEqual([1, 3, 12]);
});
