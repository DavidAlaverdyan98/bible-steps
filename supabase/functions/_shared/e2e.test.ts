import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { body, cleanUp, newUser, result, seedCatalog } from './test_support.ts';
import type { SyncResponse } from '../sync/schema.ts';

/* End to end over HTTP through `supabase functions serve` with a real user token (D55): covers
   index.ts, the environment Supabase provides and the gateway settings. Uses the real clock. */

const opts = { sanitizeOps: false, sanitizeResources: false };
const FUNCTIONS_URL = Deno.env.get('FUNCTIONS_URL');

Deno.test({ name: 'functions over HTTP', ...opts }, async (t) => {
  if (!FUNCTIONS_URL) throw new Error('FUNCTIONS_URL is not set: run npm run functions:test');
  await seedCatalog();
  try {
    await t.step('R29: a signed-in user syncs a lesson and gets the official state', async () => {
      const u = await newUser();
      const now = new Date().toISOString();
      const res = await fetch(`${FUNCTIONS_URL}/sync`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${u.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body([result(1, { now, minutesAgo: 5 })])),
      });
      assertEquals(res.status, 200);
      const data = (await res.json()) as SyncResponse;
      assertEquals(
        data.verdicts.map((v) => [v.status, v.minutes]),
        [['accepted', 4]],
      );
      // Checked on the verdict's own day, so the test also passes just after midnight.
      const day = data.state.days.find((d) => d.date === data.verdicts[0]?.localDate);
      assertEquals(day?.minutes, 4);
      assertEquals(data.state.timeZone, 'Asia/Yerevan');
    });

    await t.step('auth: without a token the function answers 401', async () => {
      const res = await fetch(`${FUNCTIONS_URL}/sync`, {
        method: 'POST',
        body: JSON.stringify(body([])),
      });
      assertEquals(res.status, 401);
      assertEquals((await res.json()).error.code, 'unauthorized');
    });

    await t.step('R27, R28: update-profile and delete-account answer over HTTP', async () => {
      const u = await newUser();
      const headers = { Authorization: `Bearer ${u.token}`, 'Content-Type': 'application/json' };
      const upd = await fetch(`${FUNCTIONS_URL}/update-profile`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ acceptConsent: true, dailyGoal: 15 }),
      });
      assertEquals(upd.status, 200);
      const { profile } = await upd.json();
      assertEquals(profile.dailyGoal, 15);
      assertEquals(typeof profile.consentLearningDataAt, 'string');
      const del = await fetch(`${FUNCTIONS_URL}/delete-account`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ confirm: 'delete' }),
      });
      assertEquals(del.status, 200);
      assertEquals(await del.json(), { deleted: true });
    });

    await t.step('R34, D20: friends answers over HTTP (create & revoke invite)', async () => {
      const u = await newUser();
      const headers = { Authorization: `Bearer ${u.token}`, 'Content-Type': 'application/json' };
      const created = await fetch(`${FUNCTIONS_URL}/friends`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'create_invite' }),
      });
      assertEquals(created.status, 200);
      const { invite } = await created.json();
      assertEquals(typeof invite.id, 'string');
      assertEquals(typeof invite.code, 'string');
      assertEquals(invite.maxUses, 5);
      const revoked = await fetch(`${FUNCTIONS_URL}/friends`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'revoke_invite', inviteId: invite.id }),
      });
      assertEquals(revoked.status, 200);
      assertEquals(await revoked.json(), { revoked: true });
    });

    await t.step('R38, D78: challenges answers over HTTP (list)', async () => {
      const u = await newUser();
      const res = await fetch(`${FUNCTIONS_URL}/challenges`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${u.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'list' }),
      });
      assertEquals(res.status, 200);
      assertEquals(await res.json(), { challenges: [] });
    });
  } finally {
    await cleanUp();
  }
});
