import type { ApiError } from '@/api/backend';
import type { PurchaseProof, SupportApi, VerifyReply } from '@/api/supportApi';
import {
  googleAllowsMode,
  type GoogleReplacementMode,
  type SupportSummary,
} from '@/domain/supportPayments.ts';
import type { SupportStore } from '@/domain/supportPurchase.ts';
import { err, ok, type Result } from '@/lib/result';

import { fakeOffers } from './fakeSupportSource';
import { createPayments, usableOffers } from './payments';
import { StoreError, type StorePort, type StorePurchase } from './storePort';
import { hasOffers, type SupportOffer } from './supportSource';

/* D92: real payments against a fake store and a fake server. */

const USER = '6f1c2d4e-0000-4000-8000-000000000001';
const offers = fakeOffers('usd');
const monthly = (amount: number) => offers.monthly.find((o) => o.amount === amount) as SupportOffer;
const gift = (amount: number) => offers.once.find((o) => o.amount === amount) as SupportOffer;

const NONE: SupportSummary = {
  isSupporter: false,
  store: null,
  planId: null,
  isCancelled: false,
  paidUntil: null,
  lamps: [],
  badgeVisible: false,
};

function purchase(
  store: SupportStore,
  over: Partial<StorePurchase> & { token?: string } = {},
): StorePurchase {
  const token = over.token ?? 'token-1';
  return {
    kind: 'monthly',
    productId: store === 'google' ? 'supporter' : 'supporter.monthly.3',
    basePlanId: store === 'google' ? 'monthly-3' : null,
    state: 'purchased',
    proof:
      store === 'google'
        ? { store, purchaseToken: token, productId: 'supporter' }
        : { store, transactionId: '2000000000000001' },
    raw: { token },
    ...over,
  };
}

/** A store whose payment sheet answers with whatever the test queues. */
function fakeStore(store: SupportStore = 'google') {
  let onPurchase: (p: StorePurchase) => void = () => undefined;
  let onError: (e: StoreError) => void = () => undefined;
  const port = {
    store,
    next: [] as (StorePurchase | StoreError | 'reject-cancel')[],
    owned: [] as StorePurchase[],
    finished: [] as StorePurchase[],
    bought: [] as Parameters<StorePort['buy']>[0][],
    restored: 0,
    port: null as unknown as StorePort,
    emit: (p: StorePurchase) => onPurchase(p),
  };
  port.port = {
    store,
    offers: () => Promise.resolve({ ok: true, offers: [...offers.monthly, ...offers.once] }),
    buy: (request) => {
      // Like Google Play: base plans of one subscription only change with the modes it allows.
      if (store === 'google' && request.replaces && !googleAllowsMode(request.replaces.mode)) {
        return Promise.reject(new StoreError('developer-error'));
      }
      port.bought.push(request);
      const answer = port.next.shift();
      if (answer === 'reject-cancel') return Promise.reject(new StoreError('user-cancelled'));
      // The answer arrives a moment later through the listener, as on a phone.
      setTimeout(() => {
        if (answer instanceof StoreError) onError(answer);
        else if (answer) onPurchase(answer);
      }, 0);
      return Promise.resolve();
    },
    listen: (p, e) => {
      onPurchase = p;
      onError = e;
      return () => undefined;
    },
    finish: (p) => {
      port.finished.push(p);
      return Promise.resolve();
    },
    owned: () => Promise.resolve(port.owned),
    restore: () => {
      port.restored += 1;
      return Promise.resolve();
    },
    manage: () => Promise.resolve(),
  };
  return port;
}

/** A server that saves purchases like verify-support and answers like get_support_status. */
function fakeServer() {
  const server = {
    summary: NONE,
    sent: [] as PurchaseProof[],
    fail: null as ApiError | null,
    owners: new Map<string, string>(),
    gifts: new Set<string>(['gift-token', '2000000000000009']),
    status: 'active' as VerifyReply['purchase']['status'],
    lampsLeft: ['pomegranate', 'apricot', 'sevan'],
    api: null as unknown as SupportApi,
  };
  server.api = {
    verify: (proof): Promise<Result<VerifyReply, ApiError>> => {
      server.sent.push(proof);
      if (server.fail) return Promise.resolve(err(server.fail));
      const key = proof.store === 'google' ? proof.purchaseToken : proof.transactionId;
      const isNew = !server.owners.has(key);
      server.owners.set(key, USER);
      const gift = server.gifts.has(key);
      if (!gift && isNew) {
        const lamp = server.lampsLeft.shift();
        server.summary = {
          ...server.summary,
          isSupporter: true,
          store: proof.store,
          planId: proof.store === 'google' ? 'monthly-3' : 'supporter.monthly.3',
          paidUntil: '2027-02-13T10:00:00.000Z',
          lamps: lamp ? [...server.summary.lamps, lamp] : server.summary.lamps,
        };
      }
      return Promise.resolve(
        ok({
          support: { ...server.summary, lamps: [...server.summary.lamps] },
          otherStores: [],
          purchase: { kind: gift ? 'once' : 'monthly', status: server.status },
        }),
      );
    },
    status: () => Promise.resolve(ok(server.summary)),
  };
  return server;
}

function setup(store: SupportStore = 'google') {
  const s = fakeStore(store);
  const server = fakeServer();
  let userId: string | null = USER;
  const payments = createPayments({ port: s.port, api: server.api, userId: () => userId });
  payments.start();
  return { s, server, payments, signOut: () => (userId = null) };
}

describe.each(['google', 'apple'] as const)('real payments, %s (D92)', (store) => {
  it('D92: the thank-you comes only after the server saved it; then the store finishes it', async () => {
    const { s, server, payments } = setup(store);
    s.next.push(purchase(store));
    const result = await payments.buy(monthly(3));
    expect(result).toEqual({ ok: true, value: { kind: 'monthly', lamp: 'pomegranate' } });
    expect(server.sent).toHaveLength(1);
    expect(s.finished).toHaveLength(1);
    expect(s.bought[0]?.accountId).toBe(USER);
  });

  it('D92: offline after paying: nothing is finished, and the next start checks it again', async () => {
    const { s, server, payments } = setup(store);
    server.fail = { kind: 'offline' };
    const paid = purchase(store);
    s.next.push(paid);
    expect(await payments.buy(monthly(3))).toEqual({ ok: false, error: 'unconfirmed' });
    expect(s.finished).toHaveLength(0);
    // The app opens again, online: the open purchase is saved, then finished.
    server.fail = null;
    s.owned = [paid];
    await payments.resume();
    expect(s.finished).toEqual([paid]);
    expect(payments.state.getState().summary?.isSupporter).toBe(true);
  });

  it('D92: the server failing (not offline) also leaves the purchase open', async () => {
    const { s, server, payments } = setup(store);
    server.fail = { kind: 'server', status: 500, code: 'internal' };
    s.next.push(purchase(store));
    expect(await payments.buy(monthly(3))).toEqual({ ok: false, error: 'unconfirmed' });
    expect(s.finished).toHaveLength(0);
  });

  it('D92: a pending payment gives nothing and is not sent; once paid, it is saved', async () => {
    const { s, server, payments } = setup(store);
    const pending = purchase(store, { state: 'pending' });
    s.next.push(pending);
    expect(await payments.buy(monthly(3))).toEqual({ ok: false, error: 'pending' });
    expect(server.sent).toHaveLength(0);
    expect(s.finished).toHaveLength(0);
    // Later the store says it's paid.
    s.emit({ ...pending, state: 'purchased' });
    await new Promise((r) => setTimeout(r, 0));
    expect(server.sent).toHaveLength(1);
    expect(s.finished).toHaveLength(1);
  });

  it('D92: cancelled, failed or offline at the store: no payment, no thank-you', async () => {
    const { s, payments } = setup(store);
    s.next.push(new StoreError('user-cancelled'));
    expect(await payments.buy(monthly(3))).toEqual({ ok: false, error: 'cancelled' });
    s.next.push('reject-cancel');
    expect(await payments.buy(monthly(3))).toEqual({ ok: false, error: 'cancelled' });
    s.next.push(new StoreError('developer-error'));
    expect(await payments.buy(monthly(3))).toEqual({ ok: false, error: 'failed' });
    s.next.push(new StoreError('network-error'));
    expect(await payments.buy(monthly(3))).toEqual({ ok: false, error: 'offline' });
    s.next.push(new StoreError('deferred-payment'));
    expect(await payments.buy(monthly(3))).toEqual({ ok: false, error: 'pending' });
    expect(s.finished).toHaveLength(0);
  });

  it('D92: saved but pending or refunded at the store: no thank-you', async () => {
    const { s, server, payments } = setup(store);
    server.status = 'pending';
    s.next.push(purchase(store));
    expect(await payments.buy(monthly(3))).toEqual({ ok: false, error: 'pending' });
    expect(s.finished).toHaveLength(0);
    server.status = 'refunded';
    s.next.push(purchase(store, { token: 'token-2' }));
    expect(await payments.buy(monthly(3))).toEqual({ ok: false, error: 'failed' });
  });

  it("D92: another account's purchase is refused and never finished", async () => {
    const { s, server, payments } = setup(store);
    server.fail = { kind: 'server', status: 409, code: 'purchase_other_account' };
    s.next.push(purchase(store));
    expect(await payments.buy(monthly(3))).toEqual({ ok: false, error: 'other_account' });
    expect(s.finished).toHaveLength(0);
  });

  it('D92: a one-time gift is finished as a consumable and gives no lamp', async () => {
    const { s, payments } = setup(store);
    const p = purchase(store, {
      kind: 'once',
      productId: 'gift_30',
      basePlanId: null,
      proof:
        store === 'google'
          ? { store, purchaseToken: 'gift-token', productId: 'gift_30' }
          : { store, transactionId: '2000000000000009' },
    });
    s.next.push(p);
    const result = await payments.buy(gift(30));
    expect(result.ok && result.value).toEqual({ kind: 'once', lamp: null });
    expect(s.finished[0]?.kind).toBe('once');
  });

  it('D92: Restore purchases checks what the store owns with the server', async () => {
    const { s, payments } = setup(store);
    expect(await payments.restore()).toBe('nothing');
    s.owned = [purchase(store)];
    expect(await payments.restore()).toBe('restored');
    expect(s.restored).toBe(2);
  });

  it('D92: signing in on a new phone reads support from the server and checks the store', async () => {
    const { s, server, payments } = setup(store);
    server.summary = { ...NONE, isSupporter: true, store, planId: 'x', lamps: ['pomegranate'] };
    s.owned = [purchase(store)];
    await payments.resume();
    expect(payments.state.getState().summary?.lamps).toContain('pomegranate');
    expect(server.sent).toHaveLength(1);
  });

  it('D92: "already owned" is checked with the server like a restore', async () => {
    const { s, payments } = setup(store);
    s.owned = [purchase(store)];
    s.next.push(new StoreError('already-owned'));
    const result = await payments.buy(monthly(3));
    expect(result.ok).toBe(true);
  });

  it('D92: signed out, nothing is bought', async () => {
    const { s, payments, signOut } = setup(store);
    signOut();
    expect(await payments.buy(monthly(3))).toEqual({ ok: false, error: 'failed' });
    expect(s.bought).toHaveLength(0);
  });
});

describe('plan changes (D92)', () => {
  it('D92: on Google another amount replaces the running plan without proration', async () => {
    const { s, server, payments } = setup('google');
    server.summary = { ...NONE, isSupporter: true, store: 'google', planId: 'monthly-3' };
    await payments.refresh();
    s.owned = [purchase('google', { token: 'old-token' })];
    s.next.push(purchase('google', { token: 'new-token', basePlanId: 'monthly-5' }));
    await payments.buy(monthly(5));
    expect(s.bought[0]?.replaces).toEqual({ token: 'old-token', mode: 'without-proration' });
    expect(s.bought[0]?.ref).toMatchObject({ productId: 'supporter', basePlanId: 'monthly-5' });
  });

  it('D92: the fake Google store refuses every replacement mode Google does not allow', async () => {
    const { s } = setup('google');
    const ref = {
      kind: 'monthly' as const,
      amount: 5,
      productId: 'supporter',
      basePlanId: 'monthly-5',
    };
    const modes: GoogleReplacementMode[] = [
      'with-time-proration',
      'charge-prorated-price',
      'charge-full-price',
      'without-proration',
      'deferred',
      'keep-existing',
    ];
    const accepted: GoogleReplacementMode[] = [];
    for (const mode of modes) {
      const ok = await s.port
        .buy({ ref, accountId: USER, replaces: { token: 't', mode } })
        .then(() => true)
        .catch((e: unknown) => !(e instanceof StoreError));
      if (ok) accepted.push(mode);
    }
    expect(accepted).toEqual(['charge-full-price', 'without-proration']);
  });

  it('D92: a first plan replaces nothing; on Apple the subscription group handles it', async () => {
    const g = setup('google');
    g.s.next.push(purchase('google'));
    await g.payments.buy(monthly(3));
    expect(g.s.bought[0]?.replaces).toBeNull();
    const a = setup('apple');
    a.server.summary = {
      ...NONE,
      isSupporter: true,
      store: 'apple',
      planId: 'supporter.monthly.3',
    };
    await a.payments.refresh();
    a.s.next.push(purchase('apple', { productId: 'supporter.monthly.5' }));
    await a.payments.buy(monthly(5));
    expect(a.s.bought[0]?.replaces).toBeNull();
  });
});

describe('prices (D92)', () => {
  it('D92: prices come from the store', async () => {
    const { payments } = setup('google');
    await payments.loadOffers();
    const o = payments.state.getState().offers;
    expect(o.state).toBe('ready');
    if (o.state === 'ready') expect(o.monthly.map((x) => x.price)).toContain('$3.00');
  });

  it('D92: without a store, support is not available', async () => {
    const payments = createPayments({ port: null, api: null, userId: () => USER });
    await payments.loadOffers();
    expect(payments.state.getState().offers).toEqual({ state: 'unavailable' });
  });

  const withOffers = (answer: StorePort['offers']) => {
    const store = fakeStore('google');
    store.port = { ...store.port, offers: answer };
    return createPayments({ port: store.port, api: null, userId: () => USER });
  };

  it('D92: a store with no products means support is not available (no Support card)', async () => {
    const payments = withOffers(() => Promise.resolve({ ok: true, offers: [] }));
    await payments.loadOffers();
    expect(payments.state.getState().offers).toEqual({ state: 'unavailable' });
    expect(hasOffers(payments.state.getState().offers)).toBe(false);
  });

  it('D92: an offer without a price is never shown', async () => {
    const blank = { ...monthly(5), price: ' ', label: '' };
    const payments = withOffers(() =>
      Promise.resolve({ ok: true, offers: [blank, monthly(3), monthly(3), gift(10)] }),
    );
    await payments.loadOffers();
    const o = payments.state.getState().offers;
    expect(o).toEqual({ state: 'ready', monthly: [monthly(3)], once: [gift(10)] });
    expect(hasOffers(o)).toBe(true);
    expect(usableOffers([blank])).toEqual([]);
  });

  it('D92: a store that throws while reading prices does not crash the app', async () => {
    const payments = withOffers(() => Promise.reject(new Error('billing unavailable')));
    await payments.loadOffers();
    expect(payments.state.getState().offers).toEqual({ state: 'unavailable' });
  });

  it('D92: offline and loading show no Support card', () => {
    expect(hasOffers({ state: 'offline' })).toBe(false);
    expect(hasOffers({ state: 'loading' })).toBe(false);
    expect(hasOffers({ state: 'ready', monthly: [], once: [] })).toBe(false);
  });
});
