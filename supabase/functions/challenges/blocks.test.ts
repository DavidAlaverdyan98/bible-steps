import { assertEquals } from 'jsr:@std/assert@1.0.19';

import type { ChallengeSummary } from '../_shared/challenges.ts';
import { handleAuthenticated } from '../_shared/endpoint.ts';
import { cleanUp, deps, NOW, request, sql } from '../_shared/test_support.ts';
import { runFriends } from '../friends/run.ts';
import { FriendsSchema } from '../friends/schema.ts';
import {
  befriend,
  call,
  create,
  join,
  list,
  okBody,
  person,
  plusHours,
  type User,
} from './test_helpers.ts';

/* Blocks and challenges (R36, D76, D78) against the local Supabase, with an injected clock (D55). */

const opts = { sanitizeOps: false, sanitizeResources: false };
const friendsCall = (token: string, payload: unknown, now: string = NOW) =>
  handleAuthenticated(request(token, payload), deps(now), FriendsSchema, runFriends);

async function block(by: User, target: User): Promise<void> {
  await sql`insert into public.blocks_reports (reporter_id, target_id, kind)
            values (${by.id}, ${target.id}, 'block')`;
}

async function errCode(res: Response): Promise<[number, string]> {
  const data = (await res.json()) as { error: { code: string } };
  return [res.status, data.error.code];
}

const names = (c: ChallengeSummary) => c.members.map((m) => [m.userId, m.status]);

Deno.test({ name: 'challenges and blocks', ...opts }, async (t) => {
  try {
    await t.step(
      'R36, D78: two people with a block are never put in the same new challenge',
      async () => {
        const a = await person('a');
        const b = await person('b');
        const c = await person('c');
        await befriend(a, b);
        await befriend(a, c);
        await block(c, b);
        // Together at create.
        assertEquals(
          await errCode(
            await call(a.token, {
              action: 'create',
              target: 10,
              friendIds: [b.id, c.id],
            }),
          ),
          [404, 'not_available'],
        );
        // Invited into a challenge the other is in.
        const made = await create(a, [b]);
        assertEquals(
          await errCode(
            await call(a.token, {
              action: 'invite',
              challengeId: made.id,
              friendId: c.id,
            }),
          ),
          [404, 'not_available'],
        );
        // A block made after the invitation: joining is refused and the invitation is hidden.
        const d = await person('d');
        await befriend(a, d);
        const other = await create(a, [b, d]);
        await join(b, other.id);
        await block(b, d);
        assertEquals(await list(d), []);
        assertEquals(
          await errCode(await call(d.token, { action: 'join', challengeId: other.id })),
          [404, 'not_available'],
        );
      },
    );

    await t.step(
      'R36, D78: blocking through friends cancels invitations to shared challenges',
      async () => {
        const a = await person('a');
        const b = await person('b');
        const c = await person('c');
        await befriend(a, b);
        await befriend(a, c);
        const made = await create(a, [b, c]);
        await join(b, made.id);
        await okBody(await friendsCall(c.token, { action: 'block', targetUserId: b.id }));
        const rows = await sql`select 1 from public.challenge_members
                              where challenge_id = ${made.id} and user_id = ${c.id}`;
        assertEquals(rows.length, 0);
        // Unfriending the creator cancels a pending invitation too.
        const d = await person('d');
        await befriend(a, d);
        const second = await create(a, [d]);
        await okBody(
          await friendsCall(d.token, {
            action: 'remove_friend',
            targetUserId: a.id,
          }),
        );
        assertEquals(await list(d), []);
        const gone = await sql`select 1 from public.challenge_members
                              where challenge_id = ${second.id} and user_id = ${d.id}`;
        assertEquals(gone.length, 0);
      },
    );

    await t.step(
      'R36, D78: members who block each other stay in, hidden from each other',
      async () => {
        const a = await person('a');
        const b = await person('b');
        const c = await person('c');
        await befriend(a, b);
        await befriend(a, c);
        const made = await create(a, [b, c]);
        await join(b, made.id, plusHours(NOW, 1));
        await join(c, made.id, plusHours(NOW, 2));
        await sql`update public.challenge_members set points = 4
                 where challenge_id = ${made.id} and user_id = ${b.id}`;
        await sql`update public.challenge_members set points = 3
                 where challenge_id = ${made.id} and user_id = ${c.id}`;
        await okBody(await friendsCall(b.token, { action: 'block', targetUserId: c.id }));
        const [forB] = await list(b);
        const [forC] = await list(c);
        const [forA] = await list(a);
        assertEquals(forB && names(forB), [
          [a.id, 'joined'],
          [b.id, 'joined'],
        ]);
        assertEquals(forC && names(forC), [
          [a.id, 'joined'],
          [c.id, 'joined'],
        ]);
        assertEquals(forA?.members.length, 3);
        // Everyone's work still counts in the shared total.
        assertEquals([forA?.total, forB?.total, forC?.total], [7, 7, 7]);
      },
    );

    await t.step('R36, D78: a creator with a block is hidden too, name and all', async () => {
      const a = await person('a');
      const b = await person('b');
      await befriend(a, b);
      const made = await create(a, [b]);
      await join(b, made.id, plusHours(NOW, 1));
      await okBody(await friendsCall(b.token, { action: 'block', targetUserId: a.id }));
      const [forB] = await list(b);
      assertEquals(forB?.creator, null);
      assertEquals(forB && names(forB), [[b.id, 'joined']]);
      const [forA] = await list(a);
      assertEquals(forA && names(forA), [[a.id, 'joined']]);
      assertEquals([forA?.seats, forB?.seats], [2, null]);
    });

    await t.step(
      'D76, D78: refused creates count toward the hourly limit (no probing)',
      async () => {
        const a = await person('a');
        const b = await person('b');
        const c = await person('c');
        await befriend(a, b);
        await befriend(a, c);
        await block(b, c);
        for (let i = 0; i < 10; i++) {
          assertEquals(
            await errCode(
              await call(a.token, { action: 'create', target: 10, friendIds: [b.id, c.id] }),
            ),
            [404, 'not_available'],
          );
        }
        assertEquals(
          await errCode(await call(a.token, { action: 'create', target: 10, friendIds: [b.id] })),
          [429, 'rate_limited'],
        );
      },
    );

    await t.step(
      'R36, D78: concurrent invite and non-creator block never leaves a hidden invitation row',
      async () => {
        const a = await person('a');
        const b = await person('b');
        await befriend(a, b);
        const made = await create(a, [b]);
        await join(b, made.id, plusHours(NOW, 1));
        for (let i = 0; i < 3; i++) {
          const c = await person(`c${i}`);
          await befriend(a, c);
          const [invRes, blkRes] = await Promise.all([
            call(
              a.token,
              { action: 'invite', challengeId: made.id, friendId: c.id },
              plusHours(NOW, 2 + i * 0.1),
            ),
            friendsCall(b.token, { action: 'block', targetUserId: c.id }),
          ]);
          assertEquals(blkRes.status, 200);
          assertEquals([200, 404].includes(invRes.status), true, `invite status ${invRes.status}`);
          await invRes.body?.cancel();
          await blkRes.body?.cancel();
          const leftOver = await sql`
            select 1 from public.challenge_members
             where challenge_id = ${made.id} and user_id = ${c.id}`;
          assertEquals(leftOver.length, 0);
        }
      },
    );
  } finally {
    await cleanUp();
  }
});
