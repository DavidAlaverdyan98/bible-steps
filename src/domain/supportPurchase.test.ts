import * as fc from 'fast-check';

import {
  appleSubscriptionStatus,
  claimOwner,
  classifyProduct,
  countsAsSupport,
  decideLamp,
  googleGiftStatus,
  googleSubscriptionStatus,
  monthBefore,
  nextLamp,
  normaliseAccountId,
  paidPeriod,
  SUPPORTER_LAMP_IDS,
} from './supportPurchase.ts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const NOW = '2027-01-10T12:00:00.000Z';

describe('store purchases (D92)', () => {
  test('D92: only the products we sell are recognised, the same gift IDs in both stores', () => {
    expect(classifyProduct('google', 'supporter', 'monthly-5')).toEqual({
      kind: 'monthly',
      productId: 'supporter',
      planId: 'monthly-5',
    });
    expect(classifyProduct('apple', 'supporter.monthly.500', null)).toEqual({
      kind: 'monthly',
      productId: 'supporter.monthly.500',
      planId: 'supporter.monthly.500',
    });
    expect(classifyProduct('google', 'gift_999_99', null)?.kind).toBe('once');
    expect(classifyProduct('apple', 'gift_10', null)?.kind).toBe('once');
    expect(classifyProduct('google', 'supporter', 'monthly-7')).toBeNull();
    expect(classifyProduct('google', 'supporter', null)).toBeNull();
    expect(classifyProduct('apple', 'supporter', null)).toBeNull();
    expect(classifyProduct('google', 'coins_100', null)).toBeNull();
  });

  test('D92: a purchase is tied to our user by a random ID, never an email', () => {
    expect(normaliseAccountId(A.toUpperCase())).toBe(A);
    expect(normaliseAccountId('someone@example.com')).toBeNull();
    expect(normaliseAccountId('')).toBeNull();
    expect(normaliseAccountId(null)).toBeNull();
  });

  describe('D92: who owns a purchase', () => {
    test('a saved purchase keeps its owner; another user is refused', () => {
      const saved = { savedOwner: A, accountId: A, accountExists: true };
      expect(claimOwner({ caller: A, ...saved })).toEqual({ ok: true, value: A });
      expect(claimOwner({ caller: B, ...saved })).toEqual({ ok: false, error: 'other_user' });
      expect(claimOwner({ caller: null, ...saved })).toEqual({ ok: true, value: A });
    });

    test('a new purchase goes to the account the app tied it to', () => {
      expect(
        claimOwner({ caller: A, savedOwner: null, accountId: A, accountExists: true }),
      ).toEqual({ ok: true, value: A });
      expect(
        claimOwner({ caller: B, savedOwner: null, accountId: A, accountExists: true }),
      ).toEqual({ ok: false, error: 'other_user' });
    });

    test('after the account was deleted, a new account that restores the purchase gets it', () => {
      expect(
        claimOwner({ caller: B, savedOwner: null, accountId: A, accountExists: false }),
      ).toEqual({ ok: true, value: B });
    });

    test('a notice for a deleted account, or with no account, saves nothing', () => {
      expect(
        claimOwner({ caller: null, savedOwner: null, accountId: A, accountExists: false }),
      ).toEqual({ ok: false, error: 'no_owner' });
      expect(
        claimOwner({ caller: null, savedOwner: null, accountId: null, accountExists: false }),
      ).toEqual({ ok: false, error: 'no_owner' });
      expect(
        claimOwner({ caller: null, savedOwner: null, accountId: A, accountExists: true }),
      ).toEqual({ ok: true, value: A });
    });
  });

  test('D92: a cancelled plan counts until paid-until; grace counts; hold, refund and pending do not', () => {
    const monthly = { kind: 'monthly' as const, paidUntil: '2027-01-20T00:00:00Z', isTest: false };
    expect(countsAsSupport({ ...monthly, status: 'active' }, NOW, false)).toBe(true);
    expect(countsAsSupport({ ...monthly, status: 'cancelled' }, NOW, false)).toBe(true);
    expect(countsAsSupport({ ...monthly, status: 'grace_period' }, NOW, false)).toBe(true);
    for (const status of ['on_hold', 'expired', 'refunded', 'replaced', 'pending'] as const) {
      expect(countsAsSupport({ ...monthly, status }, NOW, false)).toBe(false);
    }
    expect(
      countsAsSupport({ ...monthly, status: 'cancelled' }, '2027-01-20T00:00:00Z', false),
    ).toBe(false);
    expect(
      countsAsSupport(
        { kind: 'once', status: 'active', paidUntil: null, isTest: false },
        NOW,
        true,
      ),
    ).toBe(false);
  });

  test('D92: a test purchase counts only where the project allows it', () => {
    const p = {
      kind: 'monthly' as const,
      status: 'active' as const,
      paidUntil: '2027-02-01T00:00:00Z',
      isTest: true,
    };
    expect(countsAsSupport(p, NOW, false)).toBe(false);
    expect(countsAsSupport(p, NOW, true)).toBe(true);
  });

  test('D92: one calendar month back, clamped to the shorter month', () => {
    expect(monthBefore('2027-03-31T09:00:00.000Z')).toBe('2027-02-28T09:00:00.000Z');
    expect(monthBefore('2027-01-15T09:00:00.000Z')).toBe('2026-12-15T09:00:00.000Z');
  });

  describe('D92: the paid period', () => {
    test('Apple names it exactly', () => {
      const period = { start: '2027-01-01T09:00:00Z', end: '2027-02-01T09:00:00Z', exact: true };
      expect(paidPeriod({ period }, '2026-12-01T00:00:00Z')).toEqual({
        start: period.start,
        end: period.end,
      });
    });

    test('a Google renewal starts where the saved paid-until ended', () => {
      const period = { start: '2026-12-01T09:00:00Z', end: '2027-02-01T09:00:00Z', exact: false };
      expect(paidPeriod({ period }, '2027-01-01T09:00:00Z')).toEqual({
        start: '2027-01-01T09:00:00Z',
        end: period.end,
      });
    });

    test('a new Google purchase runs from its start, at most one month back from expiry', () => {
      const first = { start: '2027-01-01T09:00:00Z', end: '2027-02-01T09:00:00Z', exact: false };
      expect(paidPeriod({ period: first }, null)?.start).toBe('2027-01-01T09:00:00Z');
      // A plan change on Jan 20 keeps the old expiry: the period starts at the change.
      const change = { start: '2027-01-20T10:00:00Z', end: '2027-02-01T09:00:00Z', exact: false };
      expect(paidPeriod({ period: change }, null)?.start).toBe('2027-01-20T10:00:00Z');
      // A test subscription renewing every 5 minutes: from its start.
      const fast = { start: '2027-01-10T12:00:00Z', end: '2027-01-10T12:05:00Z', exact: false };
      expect(paidPeriod({ period: fast }, null)?.start).toBe('2027-01-10T12:00:00Z');
    });
  });

  describe('D92: one lamp per paid period', () => {
    const base = {
      status: 'active' as const,
      isTest: false,
      testsCount: false,
      lastLampEnd: null,
      collected: [] as string[],
      now: NOW,
    };
    const jan = { start: '2027-01-01T09:00:00Z', end: '2027-02-01T09:00:00Z' };

    test('the first paid month gives the first lamp, in LAMP_STYLES order without "original"', () => {
      expect(decideLamp({ ...base, period: jan })).toEqual({ give: true, lampId: 'pomegranate' });
      expect(nextLamp(['pomegranate'])).toBe('apricot');
      expect(SUPPORTER_LAMP_IDS).not.toContain('original');
    });

    test('three upgrades in one day give no extra lamp', () => {
      for (const hour of ['10', '13', '17']) {
        const upgrade = { start: `2027-01-01T${hour}:00:00Z`, end: `2027-02-01T${hour}:00:00Z` };
        expect(
          decideLamp({
            ...base,
            period: upgrade,
            lastLampEnd: jan.end,
            collected: ['pomegranate'],
          }),
        ).toEqual({ give: false, reason: 'already_covered' });
      }
    });

    test('paying in the other store at the same time gives no second lamp', () => {
      const other = { start: '2027-01-05T00:00:00Z', end: '2027-02-05T00:00:00Z' };
      expect(decideLamp({ ...base, period: other, lastLampEnd: jan.end }).give).toBe(false);
    });

    test('the same period twice gives nothing; the next month gives the next lamp', () => {
      expect(decideLamp({ ...base, period: jan, lastLampEnd: jan.end }).give).toBe(false);
      const feb = { start: jan.end, end: '2027-03-01T09:00:00Z' };
      expect(
        decideLamp({ ...base, period: feb, lastLampEnd: jan.end, collected: ['pomegranate'] }),
      ).toEqual({ give: true, lampId: 'apricot' });
    });

    test('a cancelled plan still gives the month it paid; grace, hold and pending give nothing yet', () => {
      expect(decideLamp({ ...base, status: 'cancelled', period: jan }).give).toBe(true);
      for (const status of ['grace_period', 'on_hold', 'pending', 'refunded', 'expired'] as const) {
        expect(decideLamp({ ...base, status, period: jan })).toEqual({
          give: false,
          reason: 'not_paid',
        });
      }
    });

    test('a period already over gives nothing', () => {
      expect(decideLamp({ ...base, period: jan, now: '2027-03-01T00:00:00Z' }).give).toBe(false);
    });

    test('a test purchase gives a lamp only where tests count', () => {
      expect(decideLamp({ ...base, isTest: true, period: jan })).toEqual({
        give: false,
        reason: 'test',
      });
      expect(decideLamp({ ...base, isTest: true, testsCount: true, period: jan }).give).toBe(true);
    });

    test('when every lamp is collected the month is still recorded, with no lamp', () => {
      expect(decideLamp({ ...base, period: jan, collected: [...SUPPORTER_LAMP_IDS] })).toEqual({
        give: true,
        lampId: null,
      });
    });

    test('lamps never overlap, whatever order the periods arrive in', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              day: fc.integer({ min: 0, max: 90 }),
              len: fc.integer({ min: 1, max: 31 }),
            }),
            {
              maxLength: 20,
            },
          ),
          (periods) => {
            let lastEnd: string | null = null;
            const given: { start: number; end: number }[] = [];
            for (const { day, len } of periods) {
              const start = Date.UTC(2027, 0, 1 + day);
              const end = start + len * 86_400_000;
              const d = decideLamp({
                ...base,
                now: '2026-12-01T00:00:00Z',
                period: { start: new Date(start).toISOString(), end: new Date(end).toISOString() },
                lastLampEnd: lastEnd,
              });
              if (d.give) {
                given.push({ start, end });
                lastEnd = new Date(Math.max(end, lastEnd ? Date.parse(lastEnd) : 0)).toISOString();
              }
            }
            for (let i = 0; i < given.length; i++)
              for (let j = i + 1; j < given.length; j++) {
                const a = given[i]!;
                const b = given[j]!;
                expect(a.start < b.end && b.start < a.end).toBe(false);
              }
          },
        ),
      );
    });
  });

  test('D92: Google subscription states', () => {
    expect(googleSubscriptionStatus('SUBSCRIPTION_STATE_ACTIVE')).toBe('active');
    expect(googleSubscriptionStatus('SUBSCRIPTION_STATE_CANCELED')).toBe('cancelled');
    expect(googleSubscriptionStatus('SUBSCRIPTION_STATE_IN_GRACE_PERIOD')).toBe('grace_period');
    expect(googleSubscriptionStatus('SUBSCRIPTION_STATE_ON_HOLD')).toBe('on_hold');
    expect(googleSubscriptionStatus('SUBSCRIPTION_STATE_PENDING')).toBe('pending');
    expect(googleSubscriptionStatus('SUBSCRIPTION_STATE_EXPIRED')).toBe('expired');
    expect(googleSubscriptionStatus('SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED')).toBe(
      'expired',
    );
    expect(googleSubscriptionStatus('SOMETHING_NEW')).toBe('expired');
    expect(googleGiftStatus(0)).toBe('active');
    expect(googleGiftStatus(1)).toBe('refunded');
    expect(googleGiftStatus(2)).toBe('pending');
  });

  test('D92: Apple subscription states; an upgrade is not a refund', () => {
    const s = (
      status: number,
      extra: Partial<Parameters<typeof appleSubscriptionStatus>[0]> = {},
    ) =>
      appleSubscriptionStatus({
        status,
        autoRenew: true,
        revoked: false,
        upgraded: false,
        ...extra,
      });
    expect(s(1)).toBe('active');
    expect(s(1, { autoRenew: false })).toBe('cancelled');
    expect(s(2)).toBe('expired');
    expect(s(3)).toBe('on_hold');
    expect(s(4)).toBe('grace_period');
    expect(s(5)).toBe('refunded');
    expect(s(1, { revoked: true })).toBe('refunded');
    expect(s(5, { revoked: true, upgraded: true })).toBe('replaced');
  });
});
