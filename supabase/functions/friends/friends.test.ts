import { assertEquals, assertMatch, assertNotEquals } from 'jsr:@std/assert@1.0.19';

import { cleanUp, newUser, NOW, sql } from '../_shared/test_support.ts';
import { call, errCode, opts, plusDays, setProfile } from './test_helpers.ts';

/* friends Edge Function: auth, invites, search, and bidirectional blocks (D20, R34, R36). */

Deno.test({ name: 'friends invites and search', ...opts }, async (t) => {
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
  } finally {
    await cleanUp();
  }
});
