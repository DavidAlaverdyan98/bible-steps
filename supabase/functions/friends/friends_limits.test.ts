import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { handleAuthenticated } from '../_shared/endpoint.ts';
import { cleanUp, deps, newUser, NOW, request, sql } from '../_shared/test_support.ts';
import { runFriends } from './run.ts';
import { FriendsSchema } from './schema.ts';

/* Rate limits and directional cooldowns for `friends` with an injected clock (D55, D76). */

const opts = { sanitizeOps: false, sanitizeResources: false };
const call = (token: string | null, payload: unknown, now: string = NOW) =>
  handleAuthenticated(request(token, payload), deps(now), FriendsSchema, runFriends);

const plusMinutes = (iso: string, mins: number) =>
  new Date(Date.parse(iso) + mins * 60_000).toISOString();
const plusHours = (iso: string, hours: number) => plusMinutes(iso, hours * 60);
const plusDays = (iso: string, days: number) => plusHours(iso, days * 24);

async function errCode(res: Response): Promise<[number, string]> {
  const data = (await res.json()) as { error: { code: string } };
  return [res.status, data.error.code];
}

Deno.test({ name: 'friends rate limits and cooldowns', ...opts }, async (t) => {
  try {
    await t.step(
      'D76: search + preview_invite share 20/hour limit and reset after 1 hour',
      async () => {
        const u = await newUser();
        for (let i = 0; i < 15; i++) {
          const res = await call(u.token, { action: 'search', username: `missing_${i}` }, NOW);
          assertEquals(res.status, 404);
          await res.body?.cancel();
        }
        for (let i = 0; i < 5; i++) {
          const res = await call(u.token, { action: 'preview_invite', code: `badcode_${i}` }, NOW);
          assertEquals(res.status, 404);
          await res.body?.cancel();
        }
        // 21st search OR preview_invite within the hour is rate-limited.
        assertEquals(
          await errCode(
            await call(u.token, { action: 'search', username: 'missing_21' }, plusMinutes(NOW, 59)),
          ),
          [429, 'rate_limited'],
        );
        assertEquals(
          await errCode(
            await call(
              u.token,
              { action: 'preview_invite', code: 'badcode_21' },
              plusMinutes(NOW, 59),
            ),
          ),
          [429, 'rate_limited'],
        );
        // At exactly 1 hour later, the window clears.
        const after = await call(
          u.token,
          { action: 'search', username: 'missing_after' },
          plusHours(NOW, 1),
        );
        assertEquals(after.status, 404);
        await after.body?.cancel();
      },
    );

    await t.step(
      'D76: send_request + open_invite share 20/hour limit and reset after 1 hour',
      async () => {
        const u = await newUser();
        for (let i = 0; i < 15; i++) {
          const res = await call(
            u.token,
            { action: 'send_request', targetUserId: crypto.randomUUID() },
            NOW,
          );
          assertEquals(res.status, 404);
          await res.body?.cancel();
        }
        for (let i = 0; i < 5; i++) {
          const res = await call(u.token, { action: 'open_invite', code: `nope_${i}` }, NOW);
          assertEquals(res.status, 404);
          await res.body?.cancel();
        }
        assertEquals(
          await errCode(
            await call(
              u.token,
              { action: 'send_request', targetUserId: crypto.randomUUID() },
              plusMinutes(NOW, 59),
            ),
          ),
          [429, 'rate_limited'],
        );
        assertEquals(
          await errCode(
            await call(u.token, { action: 'open_invite', code: 'nope_21' }, plusMinutes(NOW, 59)),
          ),
          [429, 'rate_limited'],
        );
        const after = await call(
          u.token,
          { action: 'open_invite', code: 'nope_after' },
          plusHours(NOW, 1),
        );
        assertEquals(after.status, 404);
        await after.body?.cancel();
      },
    );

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

        // A sends to B, B declines.
        assertEquals(
          (await call(a.token, { action: 'send_request', targetUserId: b.id }, NOW)).status,
          200,
        );
        assertEquals(
          (await call(b.token, { action: 'decline_request', targetUserId: a.id }, NOW)).status,
          200,
        );

        // Within 7 days, A cannot request B by send_request OR open_invite.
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

        // B CAN still immediately request A!
        const bToA = await call(
          b.token,
          { action: 'send_request', targetUserId: a.id },
          plusMinutes(NOW, 1),
        );
        assertEquals(bToA.status, 200);
        await bToA.body?.cancel();
        // Clean up B's pending request so we can test A after 7 days.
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

        // Within 24 hours, A is rate-limited toward B via both send_request and open_invite.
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
        // Failed open_invite due to cooldown must NOT increment invite.uses.
        const [invRow] = await sql<{ uses: number }[]>`
          select uses from public.invites where id = ${invB.id}`;
        assertEquals(invRow?.uses, 0);

        // B can immediately request A.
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

        // At 24 hours after cancel, A can request B again.
        const after24h = await call(
          a.token,
          { action: 'send_request', targetUserId: b.id },
          plusHours(NOW, 24),
        );
        assertEquals(after24h.status, 200);
        await after24h.body?.cancel();
      },
    );

    await t.step('D76: reports are limited to 10 per hour and reset after 1 hour', async () => {
      const a = await newUser();
      const b = await newUser();
      for (let i = 0; i < 10; i++) {
        const res = await call(
          a.token,
          { action: 'report', targetUserId: b.id, reason: 'spam' },
          NOW,
        );
        assertEquals(res.status, 200);
        await res.body?.cancel();
      }
      assertEquals(
        await errCode(
          await call(
            a.token,
            { action: 'report', targetUserId: b.id, reason: 'spam' },
            plusMinutes(NOW, 59),
          ),
        ),
        [429, 'rate_limited'],
      );
      const after = await call(
        a.token,
        { action: 'report', targetUserId: b.id, reason: 'spam' },
        plusHours(NOW, 1),
      );
      assertEquals(after.status, 200);
      await after.body?.cancel();
    });

    await t.step(
      'D76: unknown-target reports count toward the 10/hour report limit',
      async () => {
        const a = await newUser();
        const b = await newUser();
        for (let i = 0; i < 10; i++) {
          const res = await call(
            a.token,
            { action: 'report', targetUserId: crypto.randomUUID(), reason: 'spam' },
            NOW,
          );
          assertEquals(res.status, 404);
          await res.body?.cancel();
        }
        assertEquals(
          await errCode(
            await call(
              a.token,
              { action: 'report', targetUserId: b.id, reason: 'spam' },
              plusMinutes(NOW, 30),
            ),
          ),
          [429, 'rate_limited'],
        );
      },
    );

    await t.step('D76: create_invite is limited to 10/hour and resets after 1 hour', async () => {
      const a = await newUser();
      for (let i = 0; i < 10; i++) {
        const res = await call(a.token, { action: 'create_invite' }, NOW);
        assertEquals(res.status, 200);
        await res.body?.cancel();
      }
      assertEquals(
        await errCode(await call(a.token, { action: 'create_invite' }, plusMinutes(NOW, 59))),
        [429, 'rate_limited'],
      );
      const after = await call(a.token, { action: 'create_invite' }, plusHours(NOW, 1));
      assertEquals(after.status, 200);
      await after.body?.cancel();
    });

    await t.step('D76: block is limited to 30/hour and resets after 1 hour', async () => {
      const a = await newUser();
      const b = await newUser();
      for (let i = 0; i < 30; i++) {
        const res = await call(
          a.token,
          { action: 'block', targetUserId: crypto.randomUUID() },
          NOW,
        );
        assertEquals(res.status, 404);
        await res.body?.cancel();
      }
      assertEquals(
        await errCode(
          await call(a.token, { action: 'block', targetUserId: b.id }, plusMinutes(NOW, 59)),
        ),
        [429, 'rate_limited'],
      );
      const after = await call(
        a.token,
        { action: 'block', targetUserId: b.id },
        plusHours(NOW, 1),
      );
      assertEquals(after.status, 200);
      await after.body?.cancel();
    });

    await t.step(
      'D20: concurrent open_invite calls racing on the 5th use allow exactly one',
      async () => {
        const inviter = await newUser();
        const inv = (
          (await (await call(inviter.token, { action: 'create_invite' }, NOW)).json()) as {
            invite: { id: string; code: string };
          }
        ).invite;
        // Consume 4 uses first.
        for (let i = 0; i < 4; i++) {
          const g = await newUser();
          const r = await call(g.token, { action: 'open_invite', code: inv.code }, NOW);
          assertEquals(r.status, 200);
          await r.body?.cancel();
        }
        // Two users race for the 5th and final use concurrently.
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
