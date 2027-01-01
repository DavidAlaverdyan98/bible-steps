import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';

import { cleanUp, deps as syncDeps, newUser, sql } from '../test_support.ts';
import { handleHeroes, type HeroesDeps } from './heroes_handlers.ts';
import { packLinker, type PrivateStorage } from './heroes_pack.ts';
import { SimulatedStore } from './simulated_store.ts';

const now = () => new Date('2030-03-01T00:00:00.000Z');
const sha = 'a'.repeat(64);
const manifest = {
  format: 1,
  packs: [
    { course: 'bible-people', lang: 'en', level: 2, version: 3, sha256: sha, lessons: 22, bytes: 9, title: {},
      path: 'private/bible-people/en/level-2-0123456789abcdef.json' },
  ],
};
const signed: string[] = [];
const storage: PrivateStorage = {
  manifest: () => Promise.resolve(manifest),
  sign: (path, seconds) => {
    signed.push(`${path}@${seconds}`);
    return Promise.resolve(`/storage/v1/object/sign/heroes-premium/${path}?token=abc.def`);
  },
};
const base = syncDeps();
const d = (): HeroesDeps => ({
  now,
  authenticate: base.authenticate,
  sql,
  stores: { google: null, apple: null },
  simulated: { google: new SimulatedStore('google', sql, now), apple: new SimulatedStore('apple', sql, now) },
  salt: 'test-salt-for-heroes-rate-limits',
  packLink: packLinker(storage, now),
});
const pack = async (body: unknown, token?: string) => {
  const res = await handleHeroes(
    new Request('http://local/heroes-pack', {
      method: 'POST',
      headers: { 'cf-connecting-ip': `pack-${crypto.randomUUID()}`, ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body),
    }),
    d(),
    'pack',
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

Deno.test({ name: 'D108: protected downloads', sanitizeOps: false, sanitizeResources: false }, async (t) => {
  const token = `sim-${crypto.randomUUID()}`;
  const proof = { store: 'simulated', platform: 'google', token };
  const buy = (extra: Record<string, string>) =>
    handleHeroes(
      new Request('http://local', { method: 'POST', headers: { 'cf-connecting-ip': 'pack-buy' }, body: JSON.stringify({ proof: { ...proof, ...extra } }) }),
      d(),
      'verify',
    ).then((r) => r.body?.cancel());
  try {
    await t.step('D108: no access, no link; a proof alone changes nothing in the store', async () => {
      assertEquals((await pack({ level: 2, lang: 'en' })).status, 401);
      // A pack request never buys: plan and action are ignored.
      const r = await pack({ level: 2, lang: 'en', proof: { ...proof, plan: 'monthly' } });
      assertEquals(r.status, 404);
      assertEquals(signed, []);
    });

    await t.step('D108: with access, one hero and language for five minutes', async () => {
      await buy({ plan: 'monthly' });
      const r = await pack({ level: 2, lang: 'en', proof });
      assertEquals(r.status, 200);
      assertEquals(r.body.sha256, sha);
      assertEquals(r.body.version, 3);
      assert(String(r.body.path).startsWith('/storage/v1/object/sign/heroes-premium/private/bible-people/en/level-2-'));
      assertEquals(signed, ['private/bible-people/en/level-2-0123456789abcdef.json@300']);
      assertEquals(r.body.expiresAt, '2030-03-01T00:05:00.000Z');
      assertEquals((await pack({ level: 3, lang: 'en', proof })).status, 404);
      assertEquals((await pack({ level: 2, lang: 'ru', proof })).status, 404);
    });

    await t.step('D108: after a refund, downloads stop', async () => {
      await buy({ action: 'refund' });
      const r = await pack({ level: 2, lang: 'en', proof });
      assertEquals([r.status, (r.body.error as { code: string }).code], [403, 'no_access']);
    });

    await t.step('D108: a claimed purchase downloads with the account, not as a guest', async () => {
      const a = await newUser();
      const other = `sim-${crypto.randomUUID()}`;
      await handleHeroes(
        new Request('http://local', { method: 'POST', headers: { Authorization: `Bearer ${a.token}`, 'cf-connecting-ip': 'pack-a' },
          body: JSON.stringify({ proof: { store: 'simulated', platform: 'google', token: other, plan: 'yearly' } }) }),
        d(),
        'verify',
      ).then((r) => r.body?.cancel());
      assertEquals((await pack({ level: 2, lang: 'en' }, a.token)).status, 200);
      const guest = await pack({ level: 2, lang: 'en', proof: { store: 'simulated', platform: 'google', token: other } });
      assertEquals(guest.status, 409);
      await sql`delete from admin.heroes_subscriptions where purchase_id=${other}`;
    });
  } finally {
    await sql`delete from admin.heroes_subscriptions where purchase_id=${token}`;
    await cleanUp();
  }
});
