import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { cleanUp, newUser, NOW, sql } from '../_shared/test_support.ts';
import { call, errCode, opts, plusDays, plusHours, plusMinutes } from './test_helpers.ts';

/* Directional cooldowns and concurrent invite-use cap for `friends` (D20, D55, D76). */

Deno.test({ name: 'friends cooldowns and invite concurrency', ...opts }, async (t) => {
  try {
    await t.step(
      'D76: after B declines A, A cannot request B for 7 days (search or invite), but B can always request A',
      async () => {
        const a = await newUser();
        const b = await newUser();
        const invB = (
          (await (await call(b.token, { action: 'create_invite' }, NOW)).json()) as {
            invite: { code: string };
          }
        ).invite;

        assertEquals(
          (await call(a.token, { action: 'send_request', targetUserId: b.id }, NOW)).status,
          200,
        );
        assertEquals(
          (await call(b.token, { action: 'decline_request', targetUserId: a.id }, NOW)).status,
          200,
        );

        assertEquals(
          await errCode(
            await call(a.token, { action: 'send_request', targetUserId: b.id }, plusDays(NOW, 6)),
          ),
          [429, 'rate_limited'],
        );
        assertEquals(
          await errCode(
            await call(a.token, { action: 'open_invite', code: invB.code }, plusDays(NOW, 6)),
          ),
          [429, 'rate_limited'],
        );

        // B can still immediately request A.
        const bToA = await call(
          b.token,
          { action: 'send_request', targetUserId: a.id },
          plusMinutes(NOW, 1),
        );
        assertEquals(bToA.status, 200);
        await bToA.body?.cancel();
        assertEquals(
          (
            await call(
              b.token,
              { action: 'cancel_request', targetUserId: a.id },
              plusMinutes(NOW, 2),
            )
          ).status,
          200,
        );

        // At exactly 7 days after decline, A can request B again.
        const after7d = await call(
          a.token,
          { action: 'send_request', targetUserId: b.id },
          plusDays(NOW, 7),
        );
        assertEquals(after7d.status, 200);
        await after7d.body?.cancel();
      },
    );

    await t.step(
      'D76: after A cancels own request to B, A cannot request B for 24 hours, but B can always request A',
      async () => {
        const a = await newUser();
        const b = await newUser();

        assertEquals(
          (await call(a.token, { action: 'send_request', targetUserId: b.id }, NOW)).status,
          200,
        );
        assertEquals(
          (await call(a.token, { action: 'cancel_request', targetUserId: b.id }, NOW)).status,
          200,
        );

        const invB = (
          (await (await call(b.token, { action: 'create_invite' }, NOW)).json()) as {
            invite: { id: string; code: string };
          }
        ).invite;
        assertEquals(
          await errCode(
            await call(a.token, { action: 'send_request', targetUserId: b.id }, plusHours(NOW, 23)),
          ),
          [429, 'rate_limited'],
        );
        assertEquals(
          await errCode(
            await call(a.token, { action: 'open_invite', code: invB.code }, plusHours(NOW, 23)),
          ),
          [429, 'rate_limited'],
        );
        const [invRow] = await sql<{ uses: number }[]>`
          select uses from public.invites where id = ${invB.id}`;
        assertEquals(invRow?.uses, 0);

        const bToA = await call(
          b.token,
          { action: 'send_request', targetUserId: a.id },
          plusMinutes(NOW, 1),
        );
        assertEquals(bToA.status, 200);
        await bToA.body?.cancel();
        assertEquals(
          (
            await call(
              b.token,
              { action: 'cancel_request', targetUserId: a.id },
              plusMinutes(NOW, 2),
            )
          ).status,
          200,
        );

        const after24h = await call(
          a.token,
          { action: 'send_request', targetUserId: b.id },
          plusHours(NOW, 24),
        );
        assertEquals(after24h.status, 200);
        await after24h.body?.cancel();
      },
    );

    await t.step(
      'D20: concurrent open_invite calls racing on the 5th use allow exactly one',
      async () => {
        const inviter = await newUser();
        const inv = (
          (await (await call(inviter.token, { action: 'create_invite' }, NOW)).json()) as {
            invite: { id: string; code: string };
          }
        ).invite;
        for (let i = 0; i < 4; i++) {
          const g = await newUser();
          const r = await call(g.token, { action: 'open_invite', code: inv.code }, NOW);
          assertEquals(r.status, 200);
          await r.body?.cancel();
        }
        const [u1, u2] = await Promise.all([newUser(), newUser()]);
        const [r1, r2] = await Promise.all([
          call(u1.token, { action: 'open_invite', code: inv.code }, NOW),
          call(u2.token, { action: 'open_invite', code: inv.code }, NOW),
        ]);
        const statuses = [r1.status, r2.status].sort((x, y) => x - y);
        assertEquals(statuses, [200, 404]);
        await r1.body?.cancel();
        await r2.body?.cancel();
        const [row] = await sql<{ uses: number }[]>`
          select uses from public.invites where id = ${inv.id}`;
        assertEquals(row?.uses, 5);
      },
    );
  } finally {
    await cleanUp();
  }
});
