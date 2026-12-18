import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { cleanUp, newUser, NOW } from '../_shared/test_support.ts';
import { call, errCode, opts, plusHours, plusMinutes } from './test_helpers.ts';

/* Hourly rate limits for `friends` with an injected clock (D55, D76). */

Deno.test({ name: 'friends hourly rate limits', ...opts }, async (t) => {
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

    await t.step('D76: unknown-target reports count toward the 10/hour report limit', async () => {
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
    });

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
        const res = await call(a.token, { action: 'block', targetUserId: crypto.randomUUID() }, NOW);
        assertEquals(res.status, 404);
        await res.body?.cancel();
      }
      assertEquals(
        await errCode(
          await call(a.token, { action: 'block', targetUserId: b.id }, plusMinutes(NOW, 59)),
        ),
        [429, 'rate_limited'],
      );
      const after = await call(a.token, { action: 'block', targetUserId: b.id }, plusHours(NOW, 1));
      assertEquals(after.status, 200);
      await after.body?.cancel();
    });
  } finally {
    await cleanUp();
  }
});
