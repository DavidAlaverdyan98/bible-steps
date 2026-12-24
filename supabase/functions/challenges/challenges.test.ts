import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';

import type { ChallengeSummary } from '../_shared/challenges.ts';
import { cleanUp, newUser, NOW, sql } from '../_shared/test_support.ts';
import { befriend, call, create, join, list, okBody, person, plusHours } from './test_helpers.ts';

/* The challenges function's actions against the local Supabase, with an injected clock (D55).
   Points through sync are in points.test.ts. */

const opts = { sanitizeOps: false, sanitizeResources: false };

async function errCode(res: Response): Promise<[number, string]> {
  const data = (await res.json()) as { error: { code: string } };
  return [res.status, data.error.code];
}

const names = (c: ChallengeSummary) => c.members.map((m) => [m.userId, m.status]);

Deno.test({ name: 'challenges actions', ...opts }, async (t) => {
  try {
    await t.step('auth, consent and a strict schema', async () => {
      assertEquals(await errCode(await call(null, { action: 'list' })), [401, 'unauthorized']);
      const unconsented = await newUser({ consent: false });
      assertEquals(await errCode(await call(unconsented.token, { action: 'list' })), [
        403,
        'consent_required',
      ]);
      const u = await person('schema');
      const bad = [
        { action: 'list', extra: 1 },
        { action: 'create', target: 25, friendIds: [crypto.randomUUID()] },
        { action: 'create', target: 10, friendIds: [] },
        {
          action: 'create',
          target: 10,
          friendIds: Array.from({ length: 5 }, () => crypto.randomUUID()),
        },
      ];
      for (const payload of bad) {
        assertEquals(await errCode(await call(u.token, payload)), [400, 'invalid_request']);
      }
    });

    await t.step('D21, D78: create invites accepted friends only, for 7 × 24 hours', async () => {
      const a = await person('a');
      const b = await person('b');
      const stranger = await person('s');
      await befriend(a, b);
      assertEquals(
        await errCode(
          await call(a.token, {
            action: 'create',
            target: 10,
            friendIds: [stranger.id],
          }),
        ),
        [404, 'not_available'],
      );
      assertEquals(
        await errCode(
          await call(a.token, {
            action: 'create',
            target: 10,
            friendIds: [a.id],
          }),
        ),
        [404, 'not_available'],
      );
      const c = await create(a, [b]);
      assertEquals(c.startsAt, NOW);
      assertEquals(c.endsAt, plusHours(NOW, 7 * 24));
      assertEquals(
        [c.target, c.status, c.myStatus, c.createdByMe, c.total],
        [10, 'active', 'joined', true, 0],
      );
      // The creator sees the pending invitation, after the joined members (D38: join order).
      assertEquals(names(c), [
        [a.id, 'joined'],
        [b.id, 'invited'],
      ]);
    });

    await t.step('D78: the invitee sees who is in before joining, then joins once', async () => {
      const a = await person('a');
      const b = await person('b');
      const c = await person('c');
      await befriend(a, b);
      await befriend(a, c);
      const made = await create(a, [b, c]);
      const [invited] = await list(b);
      assertEquals(invited?.myStatus, 'invited');
      // Only joined members; other pending invitations are the creator's to see.
      assertEquals(invited && names(invited), [[a.id, 'joined']]);
      assert(invited?.creator?.username?.startsWith('a_'));
      const joined = await join(b, made.id, plusHours(NOW, 1));
      assertEquals(joined.myStatus, 'joined');
      assertEquals(names(joined), [
        [a.id, 'joined'],
        [b.id, 'joined'],
      ]);
      // Joining again changes nothing.
      assertEquals(names(await join(b, made.id, plusHours(NOW, 2))), names(joined));
      // D78: non-friend members see only username, avatar and contribution.
      const [seenByC] = await list(c);
      const keys = seenByC?.members.map((m) => Object.keys(m).sort());
      // D92: plus one boolean, whether the badge shows; never the amount or plan.
      assertEquals(keys?.[0], [
        'avatarId',
        'isMe',
        'points',
        'status',
        'supporter',
        'userId',
        'username',
      ]);
      // An ended challenge can't be joined.
      assertEquals(
        await errCode(
          await call(c.token, { action: 'join', challengeId: made.id }, plusHours(NOW, 7 * 24)),
        ),
        [409, 'challenge_ended'],
      );
    });

    await t.step('D21: at most 3 active challenges; a week later there is room again', async () => {
      const a = await person('a');
      const b = await person('b');
      await befriend(a, b);
      for (let i = 0; i < 3; i++) await create(a, [b]);
      assertEquals(
        await errCode(
          await call(a.token, {
            action: 'create',
            target: 10,
            friendIds: [b.id],
          }),
        ),
        [409, 'too_many_challenges'],
      );
      // B is only invited to the three: invitations don't count; joining does.
      const invited = await list(b);
      assertEquals(invited.length, 3);
      const x = await person('x');
      await befriend(x, b);
      const fourth = await create(x, [b]);
      for (const c of invited) await join(b, c.id);
      assertEquals(await errCode(await call(b.token, { action: 'join', challengeId: fourth.id })), [
        409,
        'too_many_challenges',
      ]);
      const later = plusHours(NOW, 7 * 24);
      await create(a, [b], later);
    });

    await t.step('R38, D21: 2–5 people; only the creator invites', async () => {
      const a = await person('a');
      const friends = await Promise.all([1, 2, 3, 4, 5].map((n) => person(`f${n}`)));
      for (const f of friends) await befriend(a, f);
      const c = await create(a, friends.slice(0, 4));
      assertEquals(c.members.length, 5);
      const [fifth] = friends.slice(4);
      assertEquals(
        await errCode(
          await call(a.token, {
            action: 'invite',
            challengeId: c.id,
            friendId: fifth?.id,
          }),
        ),
        [409, 'challenge_full'],
      );
      // A member who isn't the creator can't invite, and never learns the pending seats count.
      const [first] = friends;
      if (!first || !fifth) throw new Error('setup');
      await join(first, c.id);
      const [forCreator] = await list(a);
      const [forFirst] = await list(first);
      assertEquals([forCreator?.seats, forFirst?.seats], [5, null]);
      await befriend(first, fifth);
      assertEquals(
        await errCode(
          await call(first.token, {
            action: 'invite',
            challengeId: c.id,
            friendId: fifth.id,
          }),
        ),
        [404, 'not_available'],
      );
    });

    await t.step('D78: declining is final; the creator leaving cancels invitations', async () => {
      const a = await person('a');
      const b = await person('b');
      const c = await person('c');
      const d = await person('d');
      for (const f of [b, c, d]) await befriend(a, f);
      const made = await create(a, [b, c, d]);
      await okBody(await call(c.token, { action: 'leave', challengeId: made.id }));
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
      assertEquals(await errCode(await call(c.token, { action: 'join', challengeId: made.id })), [
        404,
        'not_available',
      ]);
      await join(b, made.id);
      const [forCreator] = await list(a);
      const [forMember] = await list(b);
      assertEquals(forCreator?.leftUserIds, [c.id]);
      assertEquals(forMember?.leftUserIds, []);
      await okBody(await call(a.token, { action: 'leave', challengeId: made.id }));
      // D's invitation went with the creator; B carries on alone.
      assertEquals(await list(d), []);
      const [forB] = await list(b);
      assertEquals(forB && names(forB), [[b.id, 'joined']]);
      // The last joined member leaving deletes the challenge.
      await okBody(await call(b.token, { action: 'leave', challengeId: made.id }));
      const left = await sql`select 1 from public.challenges where id = ${made.id}`;
      assertEquals(left.length, 0);
    });

    await t.step('D78: at most 10 creates and invites an hour', async () => {
      const a = await person('a');
      const b = await person('b');
      await befriend(a, b);
      for (let i = 0; i < 10; i++) {
        const c = await create(a, [b], plusHours(NOW, i / 100));
        await okBody(
          await call(a.token, { action: 'leave', challengeId: c.id }, plusHours(NOW, i / 100)),
        );
      }
      assertEquals(
        await errCode(
          await call(
            a.token,
            {
              action: 'create',
              target: 10,
              friendIds: [b.id],
            },
            plusHours(NOW, 0.5),
          ),
        ),
        [429, 'rate_limited'],
      );
      await create(a, [b], plusHours(NOW, 1.01));
    });

    await t.step(
      'D92: members see the badge only for an active supporter who turned it on',
      async () => {
        const a = await person('a');
        const b = await person('b');
        await befriend(a, b);
        const made = await create(a, [b]);
        await join(b, made.id, plusHours(NOW, 1));
        const badgeOf = async (viewer: typeof a, who: typeof a) => {
          const [seen] = (await list(viewer, plusHours(NOW, 2))).filter((x) => x.id === made.id);
          return seen?.members.find((m) => m.userId === who.id)?.supporter;
        };
        await sql`insert into public.support_purchases (user_id, store, is_test, kind, product_id,
                   plan_id, status, paid_until, store_purchase_id, order_id)
                 values (${a.id}, 'google', false, 'monthly', 'supporter', 'monthly-3', 'active',
                   ${plusHours(NOW, 24 * 20)}, ${'tok-' + a.id}, ${'GPA.' + a.id})`;
        // Setting off (the default): no badge, and nothing hints that one is hidden.
        assertEquals(await badgeOf(b, a), false);
        await sql`update public.profiles set show_supporter_badge = true where user_id = ${a.id}`;
        assertEquals(await badgeOf(b, a), true);
        // The setting alone gives no badge.
        await sql`update public.profiles set show_supporter_badge = true where user_id = ${b.id}`;
        assertEquals(await badgeOf(a, b), false);
        // Support ended: the badge is gone for everyone, the setting stays.
        await sql`update public.support_purchases set status = 'expired',
                   paid_until = now() - interval '1 day' where user_id = ${a.id}`;
        assertEquals(await badgeOf(b, a), false);
        const [kept] = await sql<{ show: boolean }[]>`
        select show_supporter_badge as show from public.profiles where user_id = ${a.id}`;
        assertEquals(kept?.show, true);
      },
    );
  } finally {
    await cleanUp();
  }
});
