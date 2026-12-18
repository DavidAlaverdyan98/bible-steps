import { assertEquals, assertMatch, assertNotEquals } from 'jsr:@std/assert@1.0.19';

import { handleAuthenticated } from '../_shared/endpoint.ts';
import { cleanUp, deps, newUser, NOW, request, sql } from '../_shared/test_support.ts';
import { runFriends } from './run.ts';
import { FriendsSchema } from './schema.ts';

/* friends Edge Function actions against local Supabase with an injected clock (D55). */

const opts = { sanitizeOps: false, sanitizeResources: false };
const call = (token: string | null, payload: unknown, now: string = NOW) =>
  handleAuthenticated(request(token, payload), deps(now), FriendsSchema, runFriends);

const plusHours = (iso: string, hours: number) =>
  new Date(Date.parse(iso) + hours * 3_600_000).toISOString();
const plusDays = (iso: string, days: number) => plusHours(iso, days * 24);

async function setProfile(userId: string, username: string, avatarId = 'sunrise') {
  await sql`update public.profiles set username = ${username}, avatar_id = ${avatarId}
             where user_id = ${userId}`;
}

async function errCode(res: Response): Promise<[number, string]> {
  const data = (await res.json()) as { error: { code: string } };
  return [res.status, data.error.code];
}

Deno.test({ name: 'friends actions', ...opts }, async (t) => {
  try {
    await t.step('auth, consent, and strict schema checks', async () => {
      const noToken = await call(null, { action: 'create_invite' });
      assertEquals(await errCode(noToken), [401, 'unauthorized']);

      const unconsented = await newUser({ consent: false });
      const noConsent = await call(unconsented.token, { action: 'create_invite' });
      assertEquals(await errCode(noConsent), [403, 'consent_required']);

      const u = await newUser();
      const extra = await call(u.token, { action: 'create_invite', extra: 1 });
      assertEquals(await errCode(extra), [400, 'invalid_request']);
    });

    await t.step(
      'D20, R34: invites create (hashed, 7d, 5 uses), preview, open, expire, max-uses, and revoke',
      async () => {
        const inviter = await newUser();
        await setProfile(inviter.id, `Inv_${inviter.id.slice(0, 6)}`, 'hills');
        const created = await call(inviter.token, { action: 'create_invite' });
        assertEquals(created.status, 200);
        const { invite } = (await created.json()) as {
          invite: { id: string; code: string; expiresAt: string; uses: number; maxUses: number };
        };
        assertEquals(invite.uses, 0);
        assertEquals(invite.maxUses, 5);
        assertEquals(invite.expiresAt, plusDays(NOW, 7));

        // DB stores only a 64-hex SHA-256 hash, never the raw code.
        const [dbRow] = await sql<{ token_hash: string }[]>`
          select token_hash from public.invites where id = ${invite.id}`;
        assertMatch(dbRow?.token_hash ?? '', /^[0-9a-f]{64}$/);
        assertNotEquals(dbRow?.token_hash, invite.code);

        // Self preview & open are refused.
        assertEquals(
          await errCode(await call(inviter.token, { action: 'preview_invite', code: invite.code })),
          [400, 'cannot_friend_self'],
        );
        assertEquals(
          await errCode(await call(inviter.token, { action: 'open_invite', code: invite.code })),
          [400, 'cannot_friend_self'],
        );

        // Preview exposes ONLY username and avatarId (no userId, streak, courses).
        const opener = await newUser();
        const preview = await call(opener.token, { action: 'preview_invite', code: invite.code });
        assertEquals(preview.status, 200);
        const previewBody = (await preview.json()) as { inviter: Record<string, unknown> };
        assertEquals(Object.keys(previewBody.inviter).sort(), ['avatarId', 'username']);
        assertEquals(previewBody.inviter.avatarId, 'hills');

        // Unknown invite code returns generic invite_invalid.
        assertEquals(
          await errCode(await call(opener.token, { action: 'preview_invite', code: 'unknownCode123' })),
          [404, 'invite_invalid'],
        );
        assertEquals(
          await errCode(await call(opener.token, { action: 'open_invite', code: 'unknownCode123' })),
          [404, 'invite_invalid'],
        );

        // Opening creates a pending request with requested_by = opener (inviter must accept).
        const opened = await call(opener.token, { action: 'open_invite', code: invite.code });
        assertEquals(opened.status, 200);
        assertEquals((await opened.json()).status, 'pending');

        // Opener cannot accept their own invite-created request; inviter accepts.
        assertEquals(
          await errCode(await call(opener.token, { action: 'accept_request', targetUserId: inviter.id })),
          [404, 'request_not_found'],
        );
        const accepted = await call(inviter.token, {
          action: 'accept_request',
          targetUserId: opener.id,
        });
        assertEquals(accepted.status, 200);
        assertEquals(await accepted.json(), { status: 'accepted' });

        // Four more distinct users exhaust max_uses = 5; a 6th gets generic invite_invalid.
        for (let i = 0; i < 4; i++) {
          const guest = await newUser();
          const res = await call(guest.token, { action: 'open_invite', code: invite.code });
          assertEquals(res.status, 200);
          await res.body?.cancel();
        }
        const sixth = await newUser();
        assertEquals(
          await errCode(await call(sixth.token, { action: 'preview_invite', code: invite.code })),
          [404, 'invite_invalid'],
        );
        assertEquals(
          await errCode(await call(sixth.token, { action: 'open_invite', code: invite.code })),
          [404, 'invite_invalid'],
        );

        // Expiry (at 7 days) and revocation return the same generic invite_invalid.
        const secondRes = await call(inviter.token, { action: 'create_invite' });
        const second = ((await secondRes.json()) as { invite: { id: string; code: string } }).invite;
        assertEquals(
          await errCode(
            await call(sixth.token, { action: 'preview_invite', code: second.code }, plusDays(NOW, 7)),
          ),
          [404, 'invite_invalid'],
        );
        assertEquals(
          await errCode(
            await call(sixth.token, { action: 'open_invite', code: second.code }, plusDays(NOW, 7)),
          ),
          [404, 'invite_invalid'],
        );

        // Non-owner cannot revoke; owner revokes and invite becomes invalid.
        assertEquals(
          await errCode(await call(sixth.token, { action: 'revoke_invite', inviteId: second.id })),
          [404, 'invite_not_found'],
        );
        const rev = await call(inviter.token, { action: 'revoke_invite', inviteId: second.id });
        assertEquals(rev.status, 200);
        assertEquals(await rev.json(), { revoked: true });
        assertEquals(
          await errCode(await call(sixth.token, { action: 'open_invite', code: second.code })),
          [404, 'invite_invalid'],
        );
      },
    );

    await t.step(
      'R34, R36: exact case-insensitive username search; no partial matches; blocked gets not_found',
      async () => {
        const a = await newUser();
        const b = await newUser();
        const name = `Armen_${b.id.slice(0, 6)}`;
        await setProfile(a.id, `Caller_${a.id.slice(0, 6)}`, 'star');
        await setProfile(b.id, name, 'compass');

        // Case-insensitive exact match works.
        const exact = await call(a.token, { action: 'search', username: name.toLowerCase() });
        assertEquals(exact.status, 200);
        assertEquals(await exact.json(), {
          user: { userId: b.id, username: name, avatarId: 'compass' },
        });

        // Partial match, wildcard, and self search all return 404 not_found.
        assertEquals(
          await errCode(await call(a.token, { action: 'search', username: name.slice(0, -1) })),
          [404, 'not_found'],
        );
        assertEquals(
          await errCode(await call(a.token, { action: 'search', username: `${name.slice(0, 5)}%` })),
          [404, 'not_found'],
        );
        assertEquals(
          await errCode(await call(b.token, { action: 'search', username: name })),
          [404, 'not_found'],
        );

        // Blocking hides in BOTH directions on search, invite preview, invite open, request, and accept.
        const inv = (
          (await (await call(b.token, { action: 'create_invite' })).json()) as {
            invite: { code: string };
          }
        ).invite;
        const invA = (
          (await (await call(a.token, { action: 'create_invite' })).json()) as {
            invite: { code: string };
          }
        ).invite;
        assertEquals((await call(b.token, { action: 'block', targetUserId: a.id })).status, 200);

        assertEquals(
          await errCode(await call(a.token, { action: 'search', username: name })),
          [404, 'not_found'],
        );
        assertEquals(
          await errCode(await call(b.token, { action: 'search', username: `Caller_${a.id.slice(0, 6)}` })),
          [404, 'not_found'],
        );
        assertEquals(
          await errCode(await call(a.token, { action: 'preview_invite', code: inv.code })),
          [404, 'invite_invalid'],
        );
        assertEquals(
          await errCode(await call(a.token, { action: 'open_invite', code: inv.code })),
          [404, 'invite_invalid'],
        );
        assertEquals(
          await errCode(await call(a.token, { action: 'send_request', targetUserId: b.id })),
          [404, 'not_found'],
        );
        // Blocker B -> blocked A is also refused on preview_invite, open_invite, send_request.
        assertEquals(
          await errCode(await call(b.token, { action: 'preview_invite', code: invA.code })),
          [404, 'invite_invalid'],
        );
        assertEquals(
          await errCode(await call(b.token, { action: 'open_invite', code: invA.code })),
          [404, 'invite_invalid'],
        );
        assertEquals(
          await errCode(await call(b.token, { action: 'send_request', targetUserId: a.id })),
          [404, 'not_found'],
        );
        // Blocked accept_request is refused even if a pending row exists.
        const [uA, uB] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
        await sql`
          insert into public.friendships (user_a, user_b, status, requested_by)
          values (${uA}, ${uB}, 'pending', ${a.id})`;
        assertEquals(
          await errCode(await call(b.token, { action: 'accept_request', targetUserId: a.id })),
          [404, 'request_not_found'],
        );
        await sql`delete from public.friendships where user_a = ${uA} and user_b = ${uB}`;
      },
    );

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

        // Self-action with uppercase own UUID is refused with 400, never 500.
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

        // Request, accept, and block with uppercase targetUserId all succeed and clean up friendships.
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
