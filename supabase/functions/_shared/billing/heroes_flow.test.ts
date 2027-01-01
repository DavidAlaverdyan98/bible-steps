import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';

import type { HeroesPurchase } from '../domain/heroesBilling.ts';
import { ok } from '../domain/result.ts';
import { cleanUp, newUser, sql } from '../test_support.ts';
import { saveHeroes } from './heroes_store.ts';
import { handleReconcile, reconcile } from './reconcile.ts';

const at = (hour: number) => new Date(Date.UTC(2001, 0, 1, hour)).toISOString();
const prefix = crypto.randomUUID();
const plan = (id: string, change: Partial<HeroesPurchase> = {}): HeroesPurchase => ({
  store: 'google',
  storePurchaseId: prefix + id,
  productId: 'bibleheroes',
  planId: 'monthly',
  kind: 'heroes',
  isTest: true,
  accountId: null,
  status: 'active',
  renews: true,
  orderId: id,
  paidUntil: at(48),
  graceUntil: null,
  period: { start: at(0), end: at(48), exact: false },
  replacesStorePurchaseId: null,
  needsAcknowledge: false,
  needsConsume: false,
  ...change,
});
const save = (p: HeroesPurchase, hour: number, event?: string) =>
  sql.begin((tx) => saveHeroes(tx, p, at(hour), event));
const state = async (id: string) =>
  (
    await sql`
  select status,user_id,plan,next_plan from admin.heroes_subscriptions where purchase_id=${prefix + id}`
  )[0];

Deno.test('D108: the scheduler rejects missing configuration and wrong credentials', async () => {
  const run = () => Promise.resolve({ attempted: 0, failed: 0 });
  const req = new Request('http://local', { method: 'POST', headers: { 'x-billing-secret': 'fake' } });
  assertEquals((await handleReconcile(req, undefined, run)).status, 401);
  assertEquals((await handleReconcile(req, 'nope', run)).status, 401);
  assertEquals((await handleReconcile(req, 'fake', run)).status, 200);
});

Deno.test({ name: 'D108: Heroes history', sanitizeOps: false, sanitizeResources: false }, async (t) => {
  try {
    await t.step(
      'D108: a failed acknowledgment retries after commit and missed cancellation is recovered',
      async () => {
        const p = plan('retry', { needsAcknowledge: true });
        assert(await save(p, 0));
        let attempt = 0;
        const poll = (hour: number) =>
          reconcile({
            sql,
            now: () => new Date(at(hour)),
            stores: {
              apple: null,
              google: {
                store: 'google',
                lookup: () => Promise.resolve(ok({ ...p, status: 'cancelled' as const, renews: false })),
                confirm: async () => {
                  assertEquals((await state('retry'))?.status, 'cancelled');
                  if (++attempt === 1) throw new Error('offline');
                },
              },
            },
          });
        assertEquals(await poll(1), { attempted: 1, failed: 1 });
        assertEquals(await poll(1), { attempted: 0, failed: 0 });
        assertEquals(await poll(2), { attempted: 1, failed: 0 });
        assertEquals(attempt, 2);
      },
    );

    await t.step('D108: duplicate, delayed, hold, recovery, refund, new order', async () => {
      const p = plan('original');
      await Promise.all([save(p, 1, 'notice'), save(p, 1, 'notice')]);
      assert(!(await save({ ...p, status: 'on_hold' }, 2)));
      assert(!(await save(p, 1)));
      assert(await save(p, 3));
      const periods = await sql`
        select starts_at, stopped_at from admin.heroes_subscription_periods p
        join admin.heroes_subscriptions s on s.id=p.subscription_id
        where purchase_id=${p.storePurchaseId} order by starts_at`;
      assertEquals(periods.length, 2);
      assertEquals(periods[0]?.stopped_at, new Date(at(2)));
      assertEquals(periods[1]?.starts_at, new Date(at(3)));
      const events = await sql`select 1 from admin.billing_events e join admin.heroes_subscriptions s
        on s.id=e.subscription_id where purchase_id=${p.storePurchaseId}`;
      assertEquals(events.length, 1);
      for (const item of [p, plan('refund-first')]) {
        assert(!(await save({ ...item, status: 'refunded' }, 4)));
        assert(!(await save(item, 5)));
        assertEquals((await state(item.orderId!))?.status, 'refunded');
        assert(await save({ ...item, orderId: 'next' }, 6));
      }
    });

    await t.step(
      'D108: initial hold, shorter expiry and a delayed refund never backfill access',
      async () => {
        const p = plan('cut');
        assert(!(await save({ ...p, status: 'on_hold' }, 1)));
        assert(await save(p, 3));
        for (const hour of [4, 5]) assert(await save({ ...p, paidUntil: at(30) }, hour));
        assert(!(await save({ ...p, status: 'refunded', revokedAt: at(6) }, 10)));
        const periods = await sql`select starts_at, stopped_at from admin.heroes_subscription_periods p
        join admin.heroes_subscriptions s on s.id=p.subscription_id where purchase_id=${p.storePurchaseId}`;
        assertEquals(periods.length, 1);
        assertEquals(periods[0]?.starts_at, new Date(at(3)));
        assertEquals(periods[0]?.stopped_at, new Date(at(6)));
      },
    );

    await t.step('D108: Play changes duration at the first new paid period', async () => {
      const first = plan('month');
      const next = plan('year', { replacesStorePurchaseId: first.storePurchaseId, planId: 'yearly' });
      assert(await save(first, 0));
      assert(await save(next, 1));
      assertEquals((await state('year'))?.plan, 'monthly');
      assertEquals((await state('year'))?.next_plan, 'yearly');
      assert(await save({ ...next, paidUntil: at(96), orderId: 'renewal' }, 48));
      assertEquals((await state('year'))?.plan, 'yearly');
      assertEquals((await state('year'))?.next_plan, null);
    });

    await t.step('D108: pending leaves A usable, reconciliation recovers missing B after C', async () => {
      const user = await newUser();
      const a = plan('A');
      const b = plan('B', { replacesStorePurchaseId: a.storePurchaseId });
      const c = plan('C', { replacesStorePurchaseId: b.storePurchaseId, planId: 'yearly' });
      assert(await save(a, 0));
      await sql`update admin.heroes_subscriptions set user_id=${user.id} where purchase_id=${a.storePurchaseId}`;
      assert(!(await save({ ...b, status: 'pending' }, 1)));
      assertEquals((await state('A'))?.status, 'active');
      assert(await save(c, 2));
      const result = await reconcile({
        sql,
        now: () => new Date(at(2)),
        stores: {
          apple: null,
          google: {
            store: 'google',
            lookup: (proof) => {
              assert(proof.store === 'google');
              assertEquals(proof.purchaseToken, b.storePurchaseId);
              return Promise.resolve(ok(b));
            },
            confirm: () => Promise.reject(new Error('replaced')),
          },
        },
      });
      assertEquals(result, { attempted: 1, failed: 0 });
      assert(!(await save(a, 4)));
      assertEquals((await state('A'))?.status, 'replaced');
      assertEquals((await state('B'))?.status, 'replaced');
      assertEquals((await state('C'))?.user_id, user.id);
    });
  } finally {
    await sql`delete from admin.heroes_subscriptions where purchase_id like ${prefix + '%'}`;
    await cleanUp();
  }
});
