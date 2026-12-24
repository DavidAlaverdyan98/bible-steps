import {
  amountOf,
  amountsFor,
  DEFAULT_AMOUNT,
  monthlyAction,
  MONTHLY_AMOUNTS,
  MORE_MONTHLY_AMOUNTS,
  needsConfirmation,
  offerRef,
  ONCE_AMOUNTS,
  shortPrice,
  storeForPlatform,
  planChange,
} from './supportOffers.ts';

describe('support offers (D92)', () => {
  test('D92: monthly 1, 3, 5, 10 (3 chosen), more 50–500; once 10–999.99 (30 chosen)', () => {
    expect(MONTHLY_AMOUNTS).toEqual([1, 3, 5, 10]);
    expect(MORE_MONTHLY_AMOUNTS).toEqual([50, 100, 300, 500]);
    expect(ONCE_AMOUNTS).toEqual([10, 30, 50, 100, 500, 999.99]);
    expect(DEFAULT_AMOUNT).toEqual({ monthly: 3, once: 30 });
  });

  test('D92: 50 and above asks for one more confirmation', () => {
    expect(needsConfirmation(10)).toBe(false);
    expect(needsConfirmation(30)).toBe(false);
    expect(needsConfirmation(50)).toBe(true);
    expect(needsConfirmation(999.99)).toBe(true);
  });

  test('D92: every amount maps to a product we sell, in both stores, and back', () => {
    for (const store of ['google', 'apple'] as const) {
      for (const kind of ['monthly', 'once'] as const) {
        for (const amount of amountsFor(kind)) {
          const ref = offerRef(store, kind, amount);
          expect(ref).not.toBeNull();
          if (ref) expect(amountOf(store, ref.productId, ref.basePlanId)).toBe(amount);
        }
      }
    }
    expect(offerRef('google', 'monthly', 3)).toEqual({
      kind: 'monthly',
      amount: 3,
      productId: 'supporter',
      basePlanId: 'monthly-3',
    });
    expect(offerRef('apple', 'monthly', 500)?.productId).toBe('supporter.monthly.500');
    expect(offerRef('google', 'once', 999.99)?.productId).toBe('gift_999_99');
  });

  test('D92: amounts we do not sell have no product', () => {
    expect(offerRef('google', 'monthly', 2)).toBeNull();
    expect(offerRef('apple', 'once', 3)).toBeNull();
    expect(amountOf('google', 'supporter', 'monthly-7')).toBeNull();
    expect(amountOf('apple', 'something.else', null)).toBeNull();
  });

  test('D92: tiles drop a zero fraction from the store price and keep everything else', () => {
    expect(shortPrice('$3.00')).toBe('$3');
    expect(shortPrice('3,00 €')).toBe('3 €');
    expect(shortPrice('$999.99')).toBe('$999.99');
    expect(shortPrice('$1,000')).toBe('$1,000');
    expect(shortPrice('AMD 1,200.00')).toBe('AMD 1,200');
    expect(shortPrice('֏1200')).toBe('֏1200');
  });

  test('D92: the store follows the phone type', () => {
    expect(storeForPlatform('android')).toBe('google');
    expect(storeForPlatform('ios')).toBe('apple');
    expect(storeForPlatform('web')).toBeNull();
  });

  test('D92: the monthly button buys, changes the plan, or sends to the other store', () => {
    const plan = { store: 'google' as const, amount: 3 };
    const base = { phoneStore: 'google' as const, amount: 5 };
    expect(monthlyAction({ ...base, status: 'none', plan: null })).toBe('buy');
    expect(monthlyAction({ ...base, status: 'ended', plan: null })).toBe('buy');
    expect(monthlyAction({ ...base, status: 'active', plan })).toBe('change');
    expect(monthlyAction({ ...base, status: 'cancelled', plan })).toBe('change');
    expect(monthlyAction({ ...base, amount: 3, status: 'active', plan })).toBe('current');
    expect(monthlyAction({ ...base, phoneStore: 'apple', status: 'active', plan })).toBe(
      'other_store',
    );
  });
});

describe('plan change timing (D92)', () => {
  test('D92: Google: a new amount, higher or lower, starts at the next payment', () => {
    expect(planChange('google', 3, 10)).toBe('next_payment');
    expect(planChange('google', 10, 3)).toBe('next_payment');
  });

  test('D92: Apple: a higher amount starts now, with a refund for the unused part', () => {
    expect(planChange('apple', 3, 5)).toBe('now_refund');
    expect(planChange('apple', 10, 500)).toBe('now_refund');
  });

  test('D92: Apple: a lower amount starts at the next renewal', () => {
    expect(planChange('apple', 5, 3)).toBe('next_renewal');
    expect(planChange('apple', 500, 1)).toBe('next_renewal');
  });
});
