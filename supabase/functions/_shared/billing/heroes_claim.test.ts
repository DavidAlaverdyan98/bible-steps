import { createHmac } from 'node:crypto';

import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';

import type { HeroesPurchase } from '../domain/heroesBilling.ts';
import { HEROES_RATE_LIMITS } from '../domain/heroAccess.ts';
import { err, ok } from '../domain/result.ts';
import type { Proof, PurchaseStore } from '../support/types.ts';
import { cleanUp, deps as syncDeps, newUser, sql } from '../test_support.ts';
import { handleHeroes, type HeroesDeps, type HeroesMode } from './heroes_handlers.ts';
import { saveHeroes } from './heroes_store.ts';
import { deleteOldUnclaimed, reconcile } from './reconcile.ts';
import { SimulatedStore } from './simulated_store.ts';

const prefix = `h5-${crypto.randomUUID()}-`;
let clock = Date.parse('2030-06-01T00:00:00.000Z');
const now = () => new Date(clock);
const iso = (ms: number) => new Date(ms).toISOString();
const DAY = 86_400_000;

const purchase = (id: string, change: Partial<HeroesPurchase> = {}): HeroesPurchase => ({
  store: 'google',
  storePurchaseId: prefix + id,
  productId: 'bibleheroes',
  planId: 'monthly',
  kind: 'heroes',
  isTest: true,
  accountId: null,
  status: 'active',
  renews: true,
  orderId: `${id}-order`,
  paidUntil: iso(clock + 20 * DAY),
  graceUntil: null,
  period: { start: iso(clock - 10 * DAY), end: iso(clock + 20 * DAY), exact: false },
  replacesStorePurchaseId: null,
  needsAcknowledge: false,
  needsConsume: false,
  ...change,
});

/** A Play fake whose answers the test sets; counts lookups. */
class FakePlay implements PurchaseStore {
  readonly store = 'google' as const;
  answers = new Map<string, HeroesPurchase>();
  lookups = 0;
  lookup(proof: Proof) {
    this.lookups++;
    const p = proof.store === 'google' ? this.answers.get(proof.purchaseToken) : undefined;
    return Promise.resolve(p ? ok(p) : err('not_found' as const));
  }
  confirm() {
    return Promise.resolve();
  }
  set(p: HeroesPurchase) {
    this.answers.set(p.storePurchaseId, p);
  }
}

const play = new FakePlay();
const base = syncDeps();
const heroesDeps = (change: Partial<HeroesDeps> = {}): HeroesDeps => ({
  now,
  authenticate: base.authenticate,
  sql,
  stores: { google: play, apple: null },
  simulated: { google: new SimulatedStore('google', sql, now), apple: new SimulatedStore('apple', sql, now) },
  salt: 'test-salt-for-heroes-rate-limits',
  ...change,
});

let ip = 0;
async function call(mode: HeroesMode, body: unknown, token?: string, d = heroesDeps()) {
  const res = await handleHeroes(
    new Request('http://local/heroes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': `${prefix}${ip++}`,
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
    }),
    d,
    mode,
  );
  const json = (await res.json()) as {
    access?: { status: string; accessUntil: string | null; mine: boolean; simulated: boolean; plan: string } | null;
    error?: { code: string; message: string };
  };
  return { status: res.status, ...json };
}
const google = (id: string) => ({ proof: { store: 'google', purchaseToken: prefix + id } });
const owner = async (id: string) =>
  (await sql`select user_id from admin.heroes_subscriptions where purchase_id=${prefix + id}`)[0]?.user_id ?? null;

Deno.test({ name: 'D108: Heroes guests and claims', sanitizeOps: false, sanitizeResources: false }, async (t) => {
  try {
    await t.step('D108: a guest gets access from a store-verified proof, unclaimed', async () => {
      play.set(purchase('guest'));
      const r = await call('verify', google('guest'));
      assertEquals(r.status, 200);
      assertEquals(r.access?.status, 'active');
      assert(r.access?.accessUntil);
      assertEquals(r.access?.mine, false);
      assertEquals(await owner('guest'), null);
      const unknown = await call('verify', google('nothing'));
      assertEquals([unknown.status, unknown.error?.code], [404, 'purchase_not_found']);
    });

    await t.step('D108: a claim is atomic, repeatable and never moves to another account', async () => {
      const [a, b] = [await newUser(), await newUser()];
      play.set(purchase('claim'));
      assertEquals((await call('claim', google('claim'), a.token)).status, 200);
      const again = await call('claim', google('claim'), a.token);
      assertEquals([again.status, again.access?.mine], [200, true]);
      const other = await call('claim', google('claim'), b.token);
      assertEquals([other.status, other.error?.code], [409, 'purchase_other_account']);
      assert(!JSON.stringify(other).includes(a.id));
      const guest = await call('verify', google('claim'));
      assertEquals([guest.status, guest.error?.code], [409, 'purchase_claimed']);
      const access = await call('access', google('claim'));
      assertEquals(access.status, 409);
      assertEquals(await owner('claim'), a.id);
    });

    await t.step('D108: simultaneous claims by two accounts: exactly one wins', async () => {
      const [a, b] = [await newUser(), await newUser()];
      play.set(purchase('race'));
      const results = await Promise.all([
        call('claim', google('race'), a.token),
        call('claim', google('race'), b.token),
      ]);
      assertEquals(results.map((r) => r.status).sort(), [200, 409]);
      assert([a.id, b.id].includes(await owner('race')));
    });

    await t.step('D108: a plan change keeps the owner; no other account can claim it', async () => {
      const [a, b] = [await newUser(), await newUser()];
      const first = purchase('month');
      play.set(first);
      assertEquals((await call('claim', google('month'), a.token)).status, 200);
      const next = purchase('year', { planId: 'yearly', replacesStorePurchaseId: first.storePurchaseId });
      play.set(next);
      const changed = await call('verify', google('year'), a.token);
      assertEquals([changed.status, changed.access?.mine], [200, true]);
      assertEquals(await owner('year'), a.id);
      assertEquals((await call('claim', google('year'), b.token)).error?.code, 'purchase_other_account');
      assertEquals((await call('claim', google('month'), b.token)).error?.code, 'purchase_other_account');
      assertEquals((await call('verify', google('year'))).error?.code, 'purchase_claimed');
    });

    await t.step('D108: guests and claims wait while a replaced token is unconfirmed', async () => {
      const a = await newUser();
      const c = purchase('C', { replacesStorePurchaseId: prefix + 'B' });
      play.set(c);
      // B was never verified by itself: the replacement's chain is pending.
      assertEquals((await call('verify', google('C'))).error?.code, 'verification_pending');
      assertEquals((await call('claim', google('C'), a.token)).error?.code, 'verification_pending');
      assertEquals(await owner('C'), null);
    });

    await t.step('D108: claims need consent; deletion frees a purchase for a fresh check', async () => {
      const waiting = await newUser({ consent: false });
      play.set(purchase('deleted'));
      assertEquals((await call('claim', google('deleted'), waiting.token)).error?.code, 'consent_required');
      const a = await newUser();
      assertEquals((await call('claim', google('deleted'), a.token)).status, 200);
      await sql`delete from auth.users where id=${a.id}`;
      assertEquals(await owner('deleted'), null);
      const b = await newUser();
      const before = play.lookups;
      assertEquals((await call('claim', google('deleted'), b.token)).status, 200);
      assert(play.lookups > before, 'a new claim asks the store again');
      assertEquals(await owner('deleted'), b.id);
    });

    await t.step('D108: purchase, restore and claim always ask the store; access uses a fresh hour', async () => {
      const a = await newUser();
      play.set(purchase('fresh'));
      let before = play.lookups;
      await call('claim', google('fresh'), a.token);
      await call('claim', google('fresh'), a.token);
      assertEquals(play.lookups - before, 2);
      before = play.lookups;
      assertEquals((await call('access', {}, a.token)).access?.mine, true);
      assertEquals(play.lookups, before, 'a check from the last hour is enough');
      clock += 61 * 60_000;
      play.set(purchase('fresh', { status: 'cancelled', renews: false }));
      const later = await call('access', {}, a.token);
      assertEquals(play.lookups, before + 1);
      assertEquals(later.access?.status, 'cancelled');
      assert(later.access?.accessUntil, 'cancellation lasts to the paid date');
      // A slow store keeps the saved state.
      clock += 61 * 60_000;
      play.answers.delete(prefix + 'fresh');
      assertEquals((await call('access', {}, a.token)).access?.status, 'cancelled');
    });

    await t.step('D108: rate limits per proof and per IP, stored only as salted hashes, kept 24 hours', async () => {
      play.set(purchase('busy'));
      let last = 0;
      for (let i = 0; i <= HEROES_RATE_LIMITS.proof; i++) last = (await call('access', google('busy'))).status;
      assertEquals(last, 429);
      const salt = heroesDeps().salt!;
      const hashed = createHmac('sha256', salt).update('proof:' + prefix + 'busy').digest('hex');
      const [row] = await sql`select hits from admin.heroes_rate_limits where kind='proof' and key_hash=${hashed}`;
      assertEquals(row?.hits, HEROES_RATE_LIMITS.proof + 1);
      const raw = await sql`select 1 from admin.heroes_rate_limits where key_hash like ${'%' + prefix + '%'}`;
      assertEquals(raw.length, 0);
      // One address, many proofs: the platform's client-IP header counts, not one a client adds.
      const address = `198.51.100.${Math.floor(Math.random() * 200)}`;
      let byIp = 0;
      for (let i = 0; i <= HEROES_RATE_LIMITS.ip; i++) {
        const res = await handleHeroes(
          new Request('http://local/heroes', {
            method: 'POST',
            headers: { 'cf-connecting-ip': address, 'x-forwarded-for': `spoof-${i}` },
            body: JSON.stringify(google(`ip-${i}`)),
          }),
          heroesDeps(),
          'access',
        );
        byIp = res.status;
        await res.body?.cancel();
      }
      assertEquals(byIp, 429);
      // Counters older than 24 hours go at the next hourly run.
      clock += 25 * 3_600_000;
      await reconcile({ sql, now, stores: { google: null, apple: null } });
      const kept = await sql`select 1 from admin.heroes_rate_limits where key_hash=${hashed}`;
      assertEquals(kept.length, 0);
      const missing = await call('verify', google('busy'), undefined, heroesDeps({ salt: null }));
      assertEquals(missing.status, 503);
    });

    await t.step('D108: an account buys and changes a simulated plan through verify-heroes', async () => {
      const a = await newUser();
      const token = `sim-${crypto.randomUUID()}`;
      const sim = (extra: Record<string, string>) => ({ proof: { store: 'simulated', platform: 'google', token, ...extra } });
      const bought = await call('verify', sim({ plan: 'yearly' }), a.token);
      assertEquals([bought.status, bought.access?.mine, bought.access?.plan], [200, true, 'yearly']);
      assertEquals((await call('verify', sim({ action: 'cancel' }), a.token)).access?.status, 'cancelled');
      assertEquals((await call('access', {}, a.token)).access?.status, 'cancelled');
      // Someone who hasn't accepted the terms yet buys as a guest: nothing is linked.
      const waiting = await newUser({ consent: false });
      const other = `sim-${crypto.randomUUID()}`;
      const guest = await call('verify', { proof: { store: 'simulated', platform: 'google', token: other, plan: 'monthly' } }, waiting.token);
      assertEquals([guest.status, guest.access?.mine], [200, false]);
      const [row] = await sql`select user_id from admin.heroes_subscriptions where purchase_id=${other}`;
      assertEquals(row?.user_id, null);
      await sql`delete from admin.heroes_subscriptions where purchase_id in (${token}, ${other})`;
    });

    await t.step('D106: the simulated store works only where allowed and acts like a store', async () => {
      const token = `sim-${crypto.randomUUID()}`;
      const sim = (action?: string, plan?: string) => ({
        proof: { store: 'simulated', platform: 'google', token, ...(plan && { plan }), ...(action && { action }) },
      });
      assertEquals((await call('verify', sim(undefined, 'monthly'), undefined, heroesDeps({ simulated: null }))).status, 503);
      const bought = await call('verify', sim(undefined, 'monthly'));
      assertEquals([bought.access?.status, bought.access?.simulated], ['active', true]);
      assertEquals((await call('verify', sim('cancel'))).access?.status, 'cancelled');
      assertEquals((await call('verify', sim('resume'))).access?.status, 'active');
      const grace = await call('verify', sim('grace'));
      assertEquals(grace.access?.status, 'grace_period');
      assert(grace.access?.accessUntil, 'store-confirmed grace keeps access');
      const hold = await call('verify', sim('hold'));
      assertEquals([hold.access?.status, hold.access?.accessUntil], ['on_hold', null]);
      assertEquals((await call('verify', sim('resume'))).access?.status, 'active');
      const refunded = await call('verify', sim('refund'));
      assertEquals([refunded.access?.status, refunded.access?.accessUntil], ['refunded', null]);
      const periods = await sql`select 1 from admin.heroes_subscription_periods p
        join admin.heroes_subscriptions s on s.id = p.subscription_id where s.purchase_id = ${token}`;
      assert(periods.length > 0, 'learning history keeps its paid periods');
      const other = `sim-${crypto.randomUUID()}`;
      await call('verify', { proof: { store: 'simulated', platform: 'apple', token: other, plan: 'yearly' } });
      const expired = await call('verify', { proof: { store: 'simulated', platform: 'apple', token: other, action: 'expire' } });
      assertEquals([expired.access?.status, expired.access?.accessUntil], ['expired', null]);
      await sql`delete from admin.heroes_subscriptions where purchase_id in (${token}, ${other})`;
    });

    await t.step('D108: unclaimed records go 12 months after access ended; replaced links never block it', async () => {
      const at = clock;
      const save = (p: HeroesPurchase, when: number) => sql.begin((tx) => saveHeroes(tx, p, iso(when)));
      const old = purchase('old-a', { paidUntil: iso(at - 400 * DAY), status: 'expired', period: null });
      await save(old, at - 399 * DAY);
      const a = purchase('old-b', { paidUntil: iso(at - 390 * DAY), period: { start: iso(at - 420 * DAY), end: iso(at - 390 * DAY), exact: false } });
      const b = purchase('old-c', {
        replacesStorePurchaseId: a.storePurchaseId,
        paidUntil: iso(at - 380 * DAY),
        period: { start: iso(at - 390 * DAY), end: iso(at - 380 * DAY), exact: false },
      });
      await save(a, at - 395 * DAY);
      await save(b, at - 389 * DAY);
      // A kept (recent) record replaced by an old one keeps that one too.
      const keep = purchase('keep', { replacesStorePurchaseId: prefix + 'keep-prev' });
      await save(purchase('keep-prev'), at - 1000);
      await save(keep, at);
      await sql`update admin.heroes_subscriptions set paid_until=${iso(at - 800 * DAY)}, checked_at=${iso(at - 800 * DAY)}
        where purchase_id=${prefix + 'keep'}`;
      const owned = purchase('owned', { paidUntil: iso(at - 500 * DAY), status: 'expired', period: null });
      await save(owned, at - 499 * DAY);
      const user = await newUser();
      await sql`update admin.heroes_subscriptions set user_id=${user.id} where purchase_id=${prefix + 'owned'}`;
      const deleted = await sql.begin((tx) => deleteOldUnclaimed(tx, iso(at)));
      assert(deleted >= 3);
      const left = await sql`select purchase_id from admin.heroes_subscriptions
        where purchase_id in (${prefix + 'old-a'}, ${prefix + 'old-b'}, ${prefix + 'old-c'}, ${prefix + 'keep'}, ${prefix + 'keep-prev'}, ${prefix + 'owned'})`;
      assertEquals(left.map((r) => r.purchase_id).sort(), [prefix + 'keep', prefix + 'keep-prev', prefix + 'owned'].sort());
      const run = await reconcile({ sql, now, stores: { google: null, apple: null } });
      assertEquals(typeof run.attempted, 'number');
    });
  } finally {
    await sql`delete from admin.heroes_subscriptions where purchase_id like ${prefix + '%'}`;
    await cleanUp();
  }
});
