import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';

import { supabaseAuthenticator } from '../auth.ts';
import type { HeroesPurchase } from '../domain/heroesBilling.ts';
import { err, ok } from '../domain/result.ts';
import type { PurchaseStatus, StorePurchase, SupportStore } from '../domain/supportPurchase.ts';
import { ANON_KEY, cleanUp, newUser, request, sql, SUPABASE_URL } from '../test_support.ts';
import { handleNotice, handleVerifySupport, type VerifySupportResponse } from './handlers.ts';
import type { Lookup, NoticeReader, Proof, PurchaseStore } from './types.ts';

/* D92: the whole flow against the local Supabase, the same for Google and Apple, with each store
   replaced by a fake behind the PurchaseStore / NoticeReader interface. The real adapters are
   tested in google.test.ts and apple.test.ts. */

const DAY = 86_400_000;
const NOW = Date.now();
const at = (days: number, hours = 0) => new Date(NOW + days * DAY + hours * 3_600_000).toISOString();
const authenticate = supabaseAuthenticator(SUPABASE_URL, ANON_KEY);

/** A store that answers whatever the test set for each purchase ID. */
class FakeStore implements PurchaseStore {
  readonly answers = new Map<string, Lookup>();
  readonly confirmed: string[] = [];
  failConfirm = false;
  constructor(readonly store: SupportStore) {}
  set(id: string, p: StorePurchase) {
    this.answers.set(id, ok(p));
  }
  lookup(proof: Proof): Promise<Lookup> {
    const id = proof.store === 'google' ? proof.purchaseToken : proof.store === 'apple' ? (proof.transactionId ?? '') : proof.token;
    return Promise.resolve(this.answers.get(id) ?? err('not_found'));
  }
  confirm(p: StorePurchase): Promise<void> {
    // Like the real stores: only a purchase that needs confirming calls the store.
    if (!p.needsAcknowledge && !p.needsConsume) return Promise.resolve();
    if (this.failConfirm) return Promise.reject(new Error('down'));
    this.confirmed.push(p.storePurchaseId);
    return Promise.resolve();
  }
}

/** Notices: `{ id }` from the store, `{ id, forged: true }` from someone else. */
class FakeNotices implements NoticeReader {
  constructor(readonly store: SupportStore) {}
  async read(req: Request) {
    const body = (await req.json()) as { id: string; forged?: boolean };
    if (body.forged) return err('forged' as const);
    const proof: Proof =
      this.store === 'google'
        ? { store: 'google', purchaseToken: body.id, productId: 'supporter' }
        : { store: 'apple', transactionId: body.id };
    return ok({ kind: 'lookup' as const, proof });
  }
}

function monthly(
  store: SupportStore,
  id: string,
  owner: string,
  o: { start: string; end: string; status?: PurchaseStatus; plan?: string; isTest?: boolean; replaces?: string },
): StorePurchase {
  const plan = o.plan ?? '5';
  return {
    store,
    storePurchaseId: id,
    orderId: `order-${crypto.randomUUID()}`,
    accountId: owner,
    isTest: o.isTest ?? false,
    kind: 'monthly',
    productId: store === 'google' ? 'supporter' : `supporter.monthly.${plan}`,
    planId: store === 'google' ? `monthly-${plan}` : `supporter.monthly.${plan}`,
    status: o.status ?? 'active',
    paidUntil: o.status === 'pending' ? null : o.end,
    period: { start: o.start, end: o.end, exact: store === 'apple' },
    replacesStorePurchaseId: o.replaces ?? null,
    needsAcknowledge: store === 'google' && o.status !== 'pending',
    needsConsume: false,
  };
}

function gift(store: SupportStore, id: string, owner: string, status: PurchaseStatus = 'active'): StorePurchase {
  return {
    ...monthly(store, id, owner, { start: at(0), end: at(1) }),
    kind: 'once',
    productId: 'gift_30',
    planId: null,
    status,
    paidUntil: null,
    period: null,
    needsAcknowledge: false,
    needsConsume: store === 'google' && status === 'active',
  };
}

const stores = { google: new FakeStore('google'), apple: new FakeStore('apple') };
const side = (s: SupportStore) => ({ store: stores[s], notices: new FakeNotices(s) });
const deps = (available: Partial<Record<SupportStore, boolean>> = {}) => ({
  now: () => new Date(NOW),
  authenticate,
  sql,
  stores: {
    google: available.google === false ? null : stores.google,
    apple: available.apple === false ? null : stores.apple,
  },
});

function proofBody(s: SupportStore, id: string, productId = 'supporter') {
  return s === 'google' ? { store: s, purchaseToken: id, productId } : { store: s, transactionId: id };
}
function verify(token: string, s: SupportStore, id: string, productId?: string) {
  return handleVerifySupport(request(token, proofBody(s, id, productId)), deps());
}
async function verified(token: string, s: SupportStore, id: string, productId?: string) {
  const res = await verify(token, s, id, productId);
  if (res.status !== 200) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return (await res.json()) as VerifySupportResponse;
}
const notice = (s: SupportStore, body: unknown) =>
  handleNotice(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }), {
    now: () => new Date(NOW),
    sql,
    side: side(s),
  });

const rows = (user: string) =>
  sql<{ store: string; status: string; plan_id: string | null; replaces_id: string | null }[]>`
    select store, status, plan_id, replaces_id from public.support_purchases where user_id = ${user} order by id`.then((r) => [...r]);
const lamps = (user: string) =>
  sql<{ lamp_id: string | null }[]>`select lamp_id from public.support_lamps where user_id = ${user} order by period_start`.then(
    (r) => r.map((x) => x.lamp_id),
  );
const ids = () => (crypto.randomUUID().replace(/-/g, '').match(/\d/g) ?? []).join('').padEnd(16, '7').slice(0, 16);

Deno.test({ name: 'support: Google and Apple', sanitizeOps: false, sanitizeResources: false }, async (t) => {
  await sql`update admin.support_settings set count_test_purchases = false`;
  try {
    for (const s of ['google', 'apple'] as const) {
      const store = stores[s];
      const pid = () => (s === 'apple' ? ids() : `tok-${crypto.randomUUID()}`);

      await t.step(`D108/D92 ${s}: concurrent purchases and refund never mix ownership or lamps`, async () => {
        const u = await newUser();
        const id = pid();
        const supportId = pid();
        const support = monthly(s, supportId, u.id, { start: at(-1), end: at(29) });
        store.set(supportId, support);
        const heroes: HeroesPurchase = {
          ...support, storePurchaseId: id, accountId: null, kind: 'heroes', planId: 'monthly',
          productId: s === 'apple' ? 'bibleheroes.monthly' : 'bibleheroes', isTest: true,
          graceUntil: null, renews: true,
        };
        store.answers.set(id, ok(heroes));
        try {
          const [res, paid, rejected] = await Promise.all([
            notice(s, { id }), verified(u.token, s, supportId), verify(u.token, s, id),
          ]);
          assertEquals([res.status, paid.support.isSupporter, rejected.status], [200, true, 400]);
          const [row] = await sql`select user_id,is_test,status from admin.heroes_subscriptions where purchase_id=${id}`;
          assertEquals([row?.user_id, row?.is_test, row?.status], [null, true, 'active']);
          store.answers.set(id, ok({ ...heroes, status: 'refunded', needsAcknowledge: false }));
          assertEquals((await notice(s, { id })).status, 200);
          assertEquals((await rows(u.id)).map((p) => p.status), ['active']);
          assertEquals((await lamps(u.id)).length, 1);
        } finally {
          await sql`delete from admin.heroes_subscriptions where purchase_id=${id}`;
        }
      });

      await t.step(`D92 ${s}: a real purchase makes a supporter and gives the first lamp`, async () => {
        const u = await newUser();
        const id = pid();
        store.set(id, monthly(s, id, u.id, { start: at(0), end: at(31) }));
        const body = await verified(u.token, s, id);
        assertEquals(body.support.isSupporter, true);
        assertEquals(body.support.store, s);
        assertEquals(body.support.lamps, ['pomegranate']);
        assertEquals(body.otherStores, []);
        assertEquals(store.confirmed.includes(id), s === 'google');
      });

      await t.step(`D92 ${s}: a purchase the store doesn't know is refused and saves nothing`, async () => {
        const u = await newUser();
        const res = await verify(u.token, s, pid());
        assertEquals(res.status, 404);
        await res.body?.cancel();
        assertEquals(await rows(u.id), []);
      });

      await t.step(`D92 ${s}: the same purchase twice changes nothing`, async () => {
        const u = await newUser();
        const id = pid();
        store.set(id, monthly(s, id, u.id, { start: at(0), end: at(31) }));
        await verified(u.token, s, id);
        const again = await verified(u.token, s, id);
        assertEquals(again.support.lamps, ['pomegranate']);
        assertEquals((await rows(u.id)).length, 1);
        assertEquals((await notice(s, { id })).status, 200);
        assertEquals(await lamps(u.id), ['pomegranate']);
      });

      await t.step(`D92 ${s}: another user's purchase is refused`, async () => {
        const owner = await newUser();
        const thief = await newUser();
        const id = pid();
        store.set(id, monthly(s, id, owner.id, { start: at(0), end: at(31) }));
        const res = await verify(thief.token, s, id);
        assertEquals(res.status, 409);
        await res.body?.cancel();
        assertEquals(await rows(thief.id), []);
        // Once saved for the owner, nobody else can take it either.
        await verified(owner.token, s, id);
        const again = await verify(thief.token, s, id);
        assertEquals(again.status, 409);
        await again.body?.cancel();
      });

      await t.step(`D92 ${s}: renewal, cancellation, failed payment and refund`, async () => {
        const u = await newUser();
        const id = pid();
        store.set(id, monthly(s, id, u.id, { start: at(-20), end: at(11) }));
        await verified(u.token, s, id);
        // Renewal: the store now says paid for the next month.
        store.set(id, monthly(s, id, u.id, { start: at(11), end: at(42) }));
        assertEquals((await notice(s, { id })).status, 200);
        assertEquals(await lamps(u.id), ['pomegranate', 'apricot']);
        // Cancelled: still a supporter until paid-until, no new lamp.
        store.set(id, monthly(s, id, u.id, { start: at(11), end: at(42), status: 'cancelled' }));
        await notice(s, { id });
        let status = await verified(u.token, s, id);
        assertEquals([status.support.isSupporter, status.support.isCancelled], [true, true]);
        assertEquals(await lamps(u.id), ['pomegranate', 'apricot']);
        // Failed payment: grace still counts; on hold doesn't.
        store.set(id, monthly(s, id, u.id, { start: at(11), end: at(45), status: 'grace_period' }));
        status = await verified(u.token, s, id);
        assertEquals(status.support.isSupporter, true);
        store.set(id, monthly(s, id, u.id, { start: at(11), end: at(42), status: 'on_hold' }));
        status = await verified(u.token, s, id);
        assertEquals(status.support.isSupporter, false);
        // Refund: ends at once; lamps stay.
        store.set(id, monthly(s, id, u.id, { start: at(11), end: at(42), status: 'refunded' }));
        await notice(s, { id });
        status = await verified(u.token, s, id);
        assertEquals(status.support.isSupporter, false);
        assertEquals(status.support.lamps, ['pomegranate', 'apricot']);
      });

      await t.step(`D92 ${s}: a plan change replaces the old plan, gives no extra lamp, and isn't a refund`, async () => {
        const u = await newUser();
        const id = pid();
        store.set(id, monthly(s, id, u.id, { start: at(-1), end: at(30), plan: '3' }));
        await verified(u.token, s, id);
        let body: VerifySupportResponse;
        if (s === 'google') {
          // A new token that points to the old one; the expiry stays (charged at the next billing date).
          const next = pid();
          store.set(next, monthly(s, next, u.id, { start: at(0), end: at(30), plan: '10', replaces: id }));
          body = await verified(u.token, s, next);
          assert(store.confirmed.includes(next), 'the new purchase is acknowledged too');
          assertEquals((await rows(u.id)).map((r) => r.status), ['replaced', 'active']);
        } else {
          // Apple: the same subscription; an upgrade starts a new period at once.
          store.set(id, monthly(s, id, u.id, { start: at(0), end: at(31), plan: '10' }));
          body = await notice(s, { id }).then(() => verified(u.token, s, id));
        }
        assertEquals([body.support.isSupporter, body.support.planId], [true, s === 'google' ? 'monthly-10' : 'supporter.monthly.10']);
        assertEquals(body.support.lamps, ['pomegranate']);
      });

      if (s === 'google') {
        await t.step('D92 google: a change without proration: the plan changes now, paid-until stays, no new lamp', async () => {
          const u = await newUser();
          const first = pid();
          const paidUntil = at(30);
          store.set(first, monthly(s, first, u.id, { start: at(-1), end: paidUntil, plan: '3' }));
          await verified(u.token, s, first);
          // WITHOUT_PRORATION: Google gives a new token linked to the old one, with the same expiry.
          let previous = first;
          for (const plan of ['10', '1'] as const) {
            const next = pid();
            store.set(next, monthly(s, next, u.id, { start: at(0), end: paidUntil, plan, replaces: previous }));
            const body = await verified(u.token, s, next);
            assertEquals(body.support.planId, `monthly-${plan}`, 'the new plan counts at once');
            assertEquals(Date.parse(body.support.paidUntil ?? ''), Date.parse(paidUntil), 'paid-until stays');
            assertEquals(body.support.lamps, ['pomegranate'], 'no new lamp');
            previous = next;
          }
          assertEquals((await rows(u.id)).map((r) => r.status), ['replaced', 'replaced', 'active']);
        });
      }

      await t.step(`D92 ${s}: three upgrades in one day give one lamp`, async () => {
        const u = await newUser();
        let id = pid();
        store.set(id, monthly(s, id, u.id, { start: at(0, 1), end: at(31, 1), plan: '1' }));
        await verified(u.token, s, id);
        for (const [hour, plan] of [[3, '3'], [6, '5'], [9, '10']] as const) {
          if (s === 'google') {
            const next = pid();
            store.set(next, monthly(s, next, u.id, { start: at(0, hour), end: at(31, 1), plan, replaces: id }));
            id = next;
          } else {
            store.set(id, monthly(s, id, u.id, { start: at(0, hour), end: at(31, hour), plan }));
          }
          await verified(u.token, s, id);
        }
        assertEquals(await lamps(u.id), ['pomegranate']);
      });

      await t.step(`D92 ${s}: notices in the wrong order change nothing`, async () => {
        const u = await newUser();
        const id = pid();
        // The store is already at the second month; an old "purchased" notice arrives after the renewal.
        store.set(id, monthly(s, id, u.id, { start: at(-20), end: at(11) }));
        await verified(u.token, s, id);
        store.set(id, monthly(s, id, u.id, { start: at(11), end: at(42) }));
        await notice(s, { id });
        await notice(s, { id });
        assertEquals(await lamps(u.id), ['pomegranate', 'apricot']);
        assertEquals((await rows(u.id)).length, 1);
      });

      await t.step(`D92 ${s}: a forged notice is refused and changes nothing`, async () => {
        const u = await newUser();
        const id = pid();
        store.set(id, monthly(s, id, u.id, { start: at(0), end: at(31) }));
        const res = await notice(s, { id, forged: true });
        assertEquals(res.status, 401);
        await res.body?.cancel();
        assertEquals(await rows(u.id), []);
      });

      await t.step(`D92 ${s}: a pending payment gives nothing until it is paid`, async () => {
        const u = await newUser();
        const id = pid();
        store.set(id, monthly(s, id, u.id, { start: at(0), end: at(31), status: 'pending' }));
        const pending = await verified(u.token, s, id);
        assertEquals([pending.support.isSupporter, pending.support.lamps], [false, []]);
        assert(!store.confirmed.includes(id));
        store.set(id, monthly(s, id, u.id, { start: at(0), end: at(31) }));
        const paid = await verified(u.token, s, id);
        assertEquals([paid.support.isSupporter, paid.support.lamps], [true, ['pomegranate']]);
      });

      await t.step(`D92 ${s}: a gift gives a thank-you only, and is consumed on Google`, async () => {
        const u = await newUser();
        const id = pid();
        store.set(id, gift(s, id, u.id));
        const body = await verified(u.token, s, id, 'gift_30');
        assertEquals([body.purchase.kind, body.support.isSupporter, body.support.lamps], ['once', false, []]);
        assertEquals(store.confirmed.includes(id), s === 'google');
      });

      await t.step(`D92 ${s}: a test purchase never counts in production, and counts where allowed`, async () => {
        const u = await newUser();
        const id = pid();
        store.set(id, monthly(s, id, u.id, { start: at(0), end: at(31), isTest: true }));
        const prod = await verified(u.token, s, id);
        assertEquals([prod.support.isSupporter, prod.support.lamps], [false, []]);
        assertEquals(store.confirmed.includes(id), s === 'google', 'still acknowledged, or Google refunds it');
        await sql`update admin.support_settings set count_test_purchases = true`;
        try {
          const dev = await verified(u.token, s, id);
          assertEquals([dev.support.isSupporter, dev.support.lamps], [true, ['pomegranate']]);
        } finally {
          await sql`update admin.support_settings set count_test_purchases = false`;
        }
      });

      await t.step(`D92 ${s}: a review account's test purchase counts on production; nobody else's`, async () => {
        const reviewer = await newUser();
        const other = await newUser();
        await sql`insert into admin.support_review_accounts (user_id, label, active_until)
                  values (${reviewer.id}, ${`${s}-review`}, now() + interval '30 days')`;
        try {
          const a = pid();
          store.set(a, monthly(s, a, reviewer.id, { start: at(0), end: at(31), isTest: true }));
          const review = await verified(reviewer.token, s, a);
          assertEquals([review.support.isSupporter, review.support.lamps], [true, ['pomegranate']]);
          const b = pid();
          store.set(b, monthly(s, b, other.id, { start: at(0), end: at(31), isTest: true }));
          const ordinary = await verified(other.token, s, b);
          assertEquals([ordinary.support.isSupporter, ordinary.support.lamps], [false, []]);
        } finally {
          await sql`delete from admin.support_review_accounts where user_id = ${reviewer.id}`;
        }
      });

      await t.step(`D92 ${s}: after its end date a review account's test purchase gives nothing`, async () => {
        const reviewer = await newUser();
        await sql`insert into admin.support_review_accounts (user_id, label, added_at, active_until)
                  values (${reviewer.id}, ${`${s}-review`}, now() - interval '40 days', now() - interval '1 day')`;
        try {
          const id = pid();
          store.set(id, monthly(s, id, reviewer.id, { start: at(0), end: at(31), isTest: true }));
          const ended = await verified(reviewer.token, s, id);
          assertEquals([ended.support.isSupporter, ended.support.lamps], [false, []]);
        } finally {
          await sql`delete from admin.support_review_accounts where user_id = ${reviewer.id}`;
        }
      });

      await t.step(`D92 ${s}: a notice for a deleted account saves nothing; restoring in a new account works`, async () => {
        const gone = await newUser();
        const id = pid();
        store.set(id, monthly(s, id, gone.id, { start: at(0), end: at(31) }));
        await sql`delete from auth.users where id = ${gone.id}`;
        const res = await notice(s, { id });
        assertEquals(res.status, 200);
        await res.body?.cancel();
        const [count] = await sql<{ n: number }[]>`
          select count(*)::int as n from public.support_purchases where user_id = ${gone.id}`;
        assertEquals(count?.n, 0);
        const fresh = await newUser();
        const restored = await verified(fresh.token, s, id);
        assertEquals(restored.support.isSupporter, true);
      });

      await t.step(`D92 ${s}: if saving fails the store is asked to send the notice again`, async () => {
        const u = await newUser();
        const id = pid();
        // A product the database refuses: the save fails inside the transaction.
        store.set(id, { ...monthly(s, id, u.id, { start: at(0), end: at(31) }), productId: 'BAD ID' });
        const res = await notice(s, { id });
        assertEquals(res.status, 500);
        await res.body?.cancel();
      });

      await t.step(`D92 ${s}: if confirming with the store fails, the app and the store try again`, async () => {
        const u = await newUser();
        const id = pid();
        store.set(id, monthly(s, id, u.id, { start: at(0), end: at(31) }));
        store.failConfirm = true;
        try {
          const res = await verify(u.token, s, id);
          assertEquals(res.status, s === 'google' ? 503 : 200);
          await res.body?.cancel();
        } finally {
          store.failConfirm = false;
        }
      });
    }

    await t.step('D92: support in both stores at once: told before paying twice, both kept, one lamp a month', async () => {
      const u = await newUser();
      const g = `tok-${crypto.randomUUID()}`;
      const a = ids();
      stores.google.set(g, monthly('google', g, u.id, { start: at(0), end: at(31) }));
      stores.apple.set(a, monthly('apple', a, u.id, { start: at(2), end: at(33) }));
      await verified(u.token, 'google', g);
      const both = await verified(u.token, 'apple', a);
      assertEquals(both.otherStores, ['google']);
      assertEquals(both.support.isSupporter, true);
      assertEquals((await rows(u.id)).map((r) => [r.store, r.status]), [['google', 'active'], ['apple', 'active']]);
      assertEquals(await lamps(u.id), ['pomegranate']);
      // Next month in either store gives the next lamp once.
      stores.apple.set(a, monthly('apple', a, u.id, { start: at(33), end: at(64) }));
      stores.google.set(g, monthly('google', g, u.id, { start: at(0), end: at(62) }));
      await notice('google', { id: g });
      await notice('apple', { id: a });
      assertEquals(await lamps(u.id), ['pomegranate', 'apricot']);
    });

    await t.step('D92: a store without its secrets answers "not available"; the other keeps working', async () => {
      const u = await newUser();
      const off = await handleVerifySupport(request(u.token, proofBody('apple', ids())), deps({ apple: false }));
      assertEquals(off.status, 503);
      assertEquals(((await off.json()) as { error: { code: string } }).error.code, 'store_not_available');
      const g = `tok-${crypto.randomUUID()}`;
      stores.google.set(g, monthly('google', g, u.id, { start: at(0), end: at(31) }));
      const on = await handleVerifySupport(request(u.token, proofBody('google', g)), deps({ apple: false }));
      assertEquals(on.status, 200);
      await on.body?.cancel();
      const notices = await handleNotice(new Request('http://x', { method: 'POST', body: '{}' }), {
        now: () => new Date(NOW),
        sql,
        side: null,
      });
      assertEquals(notices.status, 503);
      await notices.body?.cancel();
    });

    await t.step('D92: verify-support needs a signed-in user and a valid body', async () => {
      const u = await newUser();
      const noUser = await handleVerifySupport(request(null, proofBody('google', 'x')), deps());
      assertEquals(noUser.status, 401);
      await noUser.body?.cancel();
      const bad = await handleVerifySupport(request(u.token, { store: 'apple', transactionId: 'abc' }), deps());
      assertEquals(bad.status, 400);
      await bad.body?.cancel();
    });
  } finally {
    await sql`update admin.support_settings set count_test_purchases = false`;
    await cleanUp();
  }
});
