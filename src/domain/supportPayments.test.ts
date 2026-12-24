import {
  GOOGLE_PLAN_CHANGE_MODE,
  googleAllowsMode,
  newLamp,
  savedOutcome,
  shouldFinish,
  shouldVerify,
  storeErrorOutcome,
  supportView,
  type SupportSummary,
} from './supportPayments.ts';

const none: SupportSummary = {
  isSupporter: false,
  store: null,
  planId: null,
  isCancelled: false,
  paidUntil: null,
  lamps: [],
  badgeVisible: false,
};

describe('support payments (D92)', () => {
  test('D92: never supported, or support ended (lamps kept)', () => {
    expect(supportView(none, 'Asia/Yerevan').status).toBe('none');
    const ended = supportView({ ...none, lamps: ['pomegranate'] }, 'Asia/Yerevan');
    expect(ended.status).toBe('ended');
    expect(ended.collected).toEqual(['pomegranate']);
    expect(ended.plan).toBeNull();
  });

  test('D92: an active Google plan shows its amount and the next lamp day', () => {
    const v = supportView(
      {
        ...none,
        isSupporter: true,
        store: 'google',
        planId: 'monthly-5',
        paidUntil: '2027-02-12T22:30:00.000Z',
        lamps: ['pomegranate'],
        badgeVisible: true,
      },
      'Asia/Yerevan',
    );
    expect(v.status).toBe('active');
    expect(v.plan).toEqual({ amount: 5, store: 'google' });
    expect(v.nextLampOn).toBe('2027-02-13');
    expect(v.endsOn).toBeNull();
    expect(v.badgeVisible).toBe(true);
  });

  test('D92: a cancelled Apple plan shows when support ends', () => {
    const v = supportView(
      {
        ...none,
        isSupporter: true,
        store: 'apple',
        planId: 'supporter.monthly.10',
        isCancelled: true,
        paidUntil: '2027-02-12T10:00:00.000Z',
      },
      'Asia/Yerevan',
    );
    expect(v.status).toBe('cancelled');
    expect(v.plan).toEqual({ amount: 10, store: 'apple' });
    expect(v.endsOn).toBe('2027-02-12');
    expect(v.nextLampOn).toBeNull();
  });

  test('D92: the lamp a purchase gave is the new one, or none', () => {
    expect(newLamp(['pomegranate'], ['pomegranate', 'apricot'])).toBe('apricot');
    expect(newLamp(['pomegranate'], ['pomegranate'])).toBeNull();
  });

  test('D92: store errors: cancelled, pending, offline, already owned, in progress', () => {
    expect(storeErrorOutcome('user-cancelled')).toBe('cancelled');
    expect(storeErrorOutcome('deferred-payment')).toBe('pending');
    expect(storeErrorOutcome('network-error')).toBe('offline');
    expect(storeErrorOutcome('already-owned')).toBe('owned');
    expect(storeErrorOutcome('purchase-in-progress')).toBe('ignore');
    expect(storeErrorOutcome('developer-error')).toBe('failed');
  });

  test('D92: a purchase is finished in the store only after the server saved it', () => {
    expect(shouldFinish('saved')).toBe(true);
    expect(shouldFinish('ended')).toBe(true);
    for (const o of [
      'pending',
      'offline',
      'other_account',
      'not_ours',
      'not_available',
      'failed',
    ] as const) {
      expect(shouldFinish(o)).toBe(false);
    }
  });

  test('D92: only a saved, running purchase gives the thank-you', () => {
    expect(savedOutcome('active')).toBe('saved');
    expect(savedOutcome('grace_period')).toBe('saved');
    expect(savedOutcome('cancelled')).toBe('saved');
    expect(savedOutcome('pending')).toBe('pending');
    for (const s of ['expired', 'refunded', 'replaced', 'on_hold'] as const) {
      expect(savedOutcome(s)).toBe('ended');
    }
  });

  test('D92: a pending payment is not sent to the server and gives nothing', () => {
    expect(shouldVerify('pending')).toBe(false);
    expect(shouldVerify('unknown')).toBe(false);
    expect(shouldVerify('purchased')).toBe(true);
  });

  test('D92: a Google plan change uses without-proration, one of the two modes Google allows', () => {
    expect(GOOGLE_PLAN_CHANGE_MODE).toBe('without-proration');
    expect(googleAllowsMode('without-proration')).toBe(true);
    expect(googleAllowsMode('charge-full-price')).toBe(true);
    for (const m of [
      'deferred',
      'with-time-proration',
      'charge-prorated-price',
      'keep-existing',
    ] as const) {
      expect(googleAllowsMode(m)).toBe(false);
    }
  });
});
