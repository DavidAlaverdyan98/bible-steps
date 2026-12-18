import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { cleanUp, newUser, sql } from '../_shared/test_support.ts';
import { call, errCode, opts, setProfile } from './test_helpers.ts';

/* friends Edge Function: requests, remove, moderation, UUID normalisation, and validation. */

Deno.test({ name: 'friends actions and moderation', ...opts }, async (t) => {
  try {
    await t.step(
      'R34, R36: send, cancel, accept, decline, remove, block, unblock, and report',
      async () => {
        const a = await newUser();
        const b = await newUser();
        const c = await newUser();

        // Send & cancel.
        assertEquals(
          (await call(a.token, { action: 'send_request', targetUserId: b.id })).status,
          200,
        );
        // Duplicate send & incoming conflict.
        assertEquals(
          await errCode(await call(a.token, { action: 'send_request', targetUserId: b.id })),
          [409, 'request_already_sent'],
        );
        assertEquals(
          await errCode(await call(b.token, { action: 'send_request', targetUserId: a.id })),
          [409, 'request_already_pending'],
        );
        // Recipient cannot cancel; sender cannot decline.
        assertEquals(
          await errCode(await call(b.token, { action: 'cancel_request', targetUserId: a.id })),
          [404, 'request_not_found'],
        );
        assertEquals(
          await errCode(await call(a.token, { action: 'decline_request', targetUserId: b.id })),
          [404, 'request_not_found'],
        );
        assertEquals(
          (await call(a.token, { action: 'cancel_request', targetUserId: b.id })).status,
          200,
        );

        // B requests A -> A accepts -> remove friend.
        assertEquals(
          (await call(b.token, { action: 'send_request', targetUserId: a.id })).status,
          200,
        );
        assertEquals(
          (await call(a.token, { action: 'accept_request', targetUserId: b.id })).status,
          200,
        );
        assertEquals(
          await errCode(await call(a.token, { action: 'send_request', targetUserId: b.id })),
          [409, 'already_friends'],
        );
        assertEquals(
          (await call(b.token, { action: 'remove_friend', targetUserId: a.id })).status,
          200,
        );
        assertEquals(
          await errCode(await call(b.token, { action: 'remove_friend', targetUserId: a.id })),
          [404, 'not_found'],
        );

        // Block removes an accepted friendship AND a pending request, and unblock leaves reports.
        assertEquals(
          (await call(b.token, { action: 'send_request', targetUserId: a.id })).status,
          200,
        );
        assertEquals(
          (await call(a.token, { action: 'accept_request', targetUserId: b.id })).status,
          200,
        );
        assertEquals(
          (await call(c.token, { action: 'send_request', targetUserId: a.id })).status,
          200,
        );
        assertEquals(
          (await call(a.token, { action: 'block', targetUserId: b.id })).status,
          200,
        );
        assertEquals(
          (await call(a.token, { action: 'block', targetUserId: c.id })).status,
          200,
        );
        const remainingFriendships = await sql`
          select 1 from public.friendships where user_a = ${a.id} or user_b = ${a.id}`;
        assertEquals(remainingFriendships.length, 0);

        // Report with valid reason & trimmed note, plus note-length and invalid-reason checks.
        assertEquals(
          await errCode(
            await call(a.token, {
              action: 'report',
              targetUserId: b.id,
              reason: 'other',
              note: 'x'.repeat(201),
            }),
          ),
          [400, 'note_too_long'],
        );
        assertEquals(
          await errCode(
            await call(a.token, {
              action: 'report',
              targetUserId: b.id,
              reason: 'made_up',
            }),
          ),
          [400, 'invalid_request'],
        );
        assertEquals(
          (
            await call(a.token, {
              action: 'report',
              targetUserId: b.id,
              reason: 'offensive_username',
              note: '  please check  ',
            })
          ).status,
          200,
        );

        // Unblock removes only A's block; A's report remains intact.
        assertEquals(
          (await call(a.token, { action: 'unblock', targetUserId: b.id })).status,
          200,
        );
        const blocksAfter = await sql<{ kind: string; note: string | null }[]>`
          select kind, note from public.blocks_reports
           where reporter_id = ${a.id} and target_id = ${b.id}`;
        assertEquals(
          blocksAfter.map((r) => ({ kind: r.kind, note: r.note })),
          [{ kind: 'report', note: 'please check' }],
        );

        // Whitespace-only report note normalises to null; remove_friend refuses a pending row.
        assertEquals(
          (
            await call(a.token, {
              action: 'report',
              targetUserId: c.id,
              reason: 'spam',
              note: '   ',
            })
          ).status,
          200,
        );
        const [blankNote] = await sql<{ note: string | null }[]>`
          select note from public.blocks_reports
           where reporter_id = ${a.id} and target_id = ${c.id} and kind = 'report'`;
        assertEquals(blankNote?.note, null);

        // Mutual block: A blocks B and B blocks A -> A unblocks B -> B's block still hides B.
        const bName = `Mut_${b.id.slice(0, 6)}`;
        await setProfile(b.id, bName, 'star');
        assertEquals((await call(a.token, { action: 'block', targetUserId: b.id })).status, 200);
        assertEquals((await call(b.token, { action: 'block', targetUserId: a.id })).status, 200);
        assertEquals((await call(a.token, { action: 'unblock', targetUserId: b.id })).status, 200);
        assertEquals(
          await errCode(await call(a.token, { action: 'search', username: bName })),
          [404, 'not_found'],
        );

        // remove_friend refuses a pending friendship.
        const d = await newUser();
        assertEquals(
          (await call(d.token, { action: 'send_request', targetUserId: b.id })).status,
          200,
        );
        assertEquals(
          await errCode(await call(d.token, { action: 'remove_friend', targetUserId: b.id })),
          [404, 'not_found'],
        );
      },
    );

    await t.step(
      'R34, R36: uppercase UUIDs in targetUserId normalise cleanly (self, request, accept, block)',
      async () => {
        const a = await newUser();
        const b = await newUser();

        assertEquals(
          await errCode(
            await call(a.token, { action: 'send_request', targetUserId: a.id.toUpperCase() }),
          ),
          [400, 'cannot_friend_self'],
        );
        assertEquals(
          await errCode(
            await call(a.token, { action: 'block', targetUserId: a.id.toUpperCase() }),
          ),
          [400, 'cannot_friend_self'],
        );

        assertEquals(
          (
            await call(a.token, { action: 'send_request', targetUserId: b.id.toUpperCase() })
          ).status,
          200,
        );
        assertEquals(
          (
            await call(b.token, { action: 'accept_request', targetUserId: a.id.toUpperCase() })
          ).status,
          200,
        );
        assertEquals(
          (await call(a.token, { action: 'block', targetUserId: b.id.toUpperCase() })).status,
          200,
        );
        const rows = await sql`
          select 1 from public.friendships
           where (user_a = ${a.id} and user_b = ${b.id})
              or (user_a = ${b.id} and user_b = ${a.id})`;
        assertEquals(rows.length, 0);
      },
    );

    await t.step(
      'R34, R36: NUL bytes in search username and report note are refused with 400 (never 500)',
      async () => {
        const a = await newUser();
        const b = await newUser();
        assertEquals(
          await errCode(await call(a.token, { action: 'search', username: 'abc\0def' })),
          [400, 'invalid_request'],
        );
        assertEquals(
          await errCode(
            await call(a.token, {
              action: 'report',
              targetUserId: b.id,
              reason: 'spam',
              note: 'bad\0note',
            }),
          ),
          [400, 'invalid_request'],
        );
      },
    );

    await t.step(
      'R27: an unconsented account cannot receive friend requests (404, no friendship row)',
      async () => {
        const a = await newUser();
        const unconsented = await newUser({ consent: false });
        assertEquals(
          await errCode(
            await call(a.token, { action: 'send_request', targetUserId: unconsented.id }),
          ),
          [404, 'not_found'],
        );
        const rows = await sql`
          select 1 from public.friendships
           where (user_a = ${a.id} and user_b = ${unconsented.id})
              or (user_a = ${unconsented.id} and user_b = ${a.id})`;
        assertEquals(rows.length, 0);
      },
    );
  } finally {
    await cleanUp();
  }
});
