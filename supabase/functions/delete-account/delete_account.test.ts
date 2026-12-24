import { assertEquals } from 'jsr:@std/assert@1.0.19';

import {
  body,
  cleanUp,
  deps,
  newUser,
  ok,
  request,
  result,
  SECRET_KEY,
  seedCatalog,
  sql,
  SUPABASE_URL,
  ANON_KEY,
  exerciseId,
} from '../_shared/test_support.ts';
import { supabaseAuthenticator } from '../_shared/auth.ts';
import { handleAuthenticated } from '../_shared/endpoint.ts';
import { runChallenges } from '../challenges/run.ts';
import { ChallengesSchema } from '../challenges/schema.ts';
import { handleSync } from '../sync/handler.ts';
import { adminDeleteUser } from './admin.ts';
import { clearChallengeMembers } from './cleanup.ts';
import { handleDeleteAccount } from './handler.ts';

/* delete-account against the local Supabase (R28, D58). */

const opts = { sanitizeOps: false, sanitizeResources: false };
const del = (token: string | null, payload: unknown) =>
  handleDeleteAccount(request(token, payload), {
    authenticate: supabaseAuthenticator(SUPABASE_URL, ANON_KEY),
    clearChallenges: clearChallengeMembers(sql),
    deleteUser: adminDeleteUser(SUPABASE_URL, SECRET_KEY),
  });

/**
 * Every public table foreign key that points at a user (at auth.users or at a profile), from the
 * database's own foreign keys (R28). Step 4 (D75, docs/privacy.md): `blocks_reports.reporter_id`
 * and `challenges.created_by` use ON DELETE SET NULL so reports keep moderation history and
 * challenges survive creator deletion; every other user FK uses ON DELETE CASCADE.
 */
const SET_NULL_FKS = new Set(['blocks_reports.reporter_id', 'challenges.created_by']);

async function userTables() {
  return await sql<{ tbl: string; col: string; delType: string }[]>`
    select c.conrelid::regclass::text as tbl, a.attname as col, c.confdeltype::text as "delType"
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
     where c.contype = 'f'
       and c.confrelid in ('auth.users'::regclass, 'public.profiles'::regclass)
       and c.connamespace = 'public'::regnamespace
     order by 1, 2`;
}

/** Rows referencing this user in auth.users and in every user-linked public table. */
async function counts(userId: string): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const [users] = await sql<
    { n: number }[]
  >`select count(*)::int as n from auth.users where id = ${userId}`;
  out['auth.users'] = users?.n ?? -1;
  for (const { tbl, col } of await userTables()) {
    const [row] = await sql<
      { n: number }[]
    >`select count(*)::int as n from ${sql(tbl)} where ${sql(col)} = ${userId}`;
    out[tbl] = (out[tbl] ?? 0) + (row?.n ?? -1);
  }
  return out;
}

const none = (c: Record<string, number>) => Object.values(c).every((n) => n === 0);

Deno.test({ name: 'delete-account', ...opts }, async (t) => {
  await seedCatalog();
  try {
    await t.step('R28: every user_id column in public is deleted with its user', async () => {
      const columns = await sql<{ tbl: string }[]>`
        select table_name as tbl from information_schema.columns
         where table_schema = 'public' and column_name = 'user_id' order by 1`;
      const linked = await userTables();
      // Every table with a user_id column has a cascading FK on user_id.
      const userIdFks = linked.filter((l) => l.col === 'user_id');
      assertEquals(
        userIdFks.map((l) => l.tbl),
        columns.map((c) => c.tbl),
      );
      assertEquals(
        userIdFks.every((l) => l.delType === 'c'),
        true,
      );
      // Every user-referencing FK in public is either CASCADE or an explicit SET NULL exception.
      assertEquals(
        linked.every((l) =>
          SET_NULL_FKS.has(`${l.tbl}.${l.col}`) ? l.delType === 'n' : l.delType === 'c',
        ),
        true,
      );
    });

    await t.step('R28: deleting removes the user and every row of theirs', async () => {
      const u = await newUser();
      const other = await newUser();
      // A wrong answer fills review_items too (Step 3).
      const lesson = result(1, { wrong: [exerciseId(1, 1)] });
      await ok(await handleSync(request(u.token, body([lesson])), deps()));
      // Fill every Step 4 social table for u so the deletion check proves each one clears.
      const [userA, userB] = u.id < other.id ? [u.id, other.id] : [other.id, u.id];
      await sql`insert into public.friendships (user_a, user_b, status, requested_by)
                values (${userA}, ${userB}, 'pending', ${u.id})`;
      await sql`insert into public.invites (token_hash, user_id, expires_at)
                values (${crypto.randomUUID().replace(/-/g, '').repeat(2)}, ${u.id},
                        now() + interval '7 days')`;
      await sql`insert into public.blocks_reports (reporter_id, target_id, kind)
                values (${u.id}, ${other.id}, 'block')`;
      await sql`insert into public.blocks_reports (reporter_id, target_id, kind, reason)
                values (${u.id}, ${other.id}, 'report', 'spam')`;
      const [ch] = await sql<{ id: string }[]>`
        insert into public.challenges (created_by, target_points, starts_at, ends_at)
        values (${u.id}, 20, now(), now() + interval '7 days')
        returning id`;
      await sql`insert into public.challenge_members (challenge_id, user_id, status, joined_at)
                values (${ch!.id}, ${u.id}, 'joined', now()),
                       (${ch!.id}, ${other.id}, 'joined', now())`;
      await sql`insert into public.push_tokens (user_id, token, platform)
                values (${u.id}, ${`ExponentPushToken[${u.id}]`}, 'ios')`;
      await sql`insert into public.push_tickets (ticket_id, user_id, token)
                values (${crypto.randomUUID()}, ${u.id}, ${`ExponentPushToken[${u.id}]`})`;
      await sql`insert into public.social_rate_events (user_id, kind, target_id)
                values (${u.id}, 'request', ${other.id})`;
      // Support (D92): a monthly purchase and the lamp it gave.
      const [purchase] = await sql<{ id: string }[]>`
        insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id,
          status, paid_until, store_purchase_id)
        values (${u.id}, 'google', true, 'monthly', 'supporter', 'monthly-1', 'active',
                now() + interval '30 days', ${`token-${u.id}`})
        returning id`;
      await sql`insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start,
                  period_end)
                values (${u.id}, ${purchase!.id}, 'pomegranate', now(), now() + interval '30 days')`;

      // Every linked table must hold a row first, or "none left" would prove nothing for it: a new
      // table fails here until this test fills it.
      const before = await counts(u.id);
      const empty = Object.entries(before)
        .filter(([, n]) => n < 1)
        .map(([t]) => t);
      assertEquals(empty, [], `no row to delete in: ${empty.join(', ')}`);
      const res = await del(u.token, { confirm: 'delete' });
      assertEquals(res.status, 200);
      assertEquals(await res.json(), { deleted: true });
      const after = await counts(u.id);
      assertEquals(none(after), true, JSON.stringify(after));
      // Privacy/moderation checks: block gone, report kept with reporter_id = null, challenge kept.
      const blocksLeft = await sql`
        select 1 from public.blocks_reports where target_id = ${other.id} and kind = 'block'`;
      assertEquals(blocksLeft.length, 0);
      const reportsLeft = await sql<{ reporter_id: string | null }[]>`
        select reporter_id from public.blocks_reports
         where target_id = ${other.id} and kind = 'report'`;
      assertEquals(reportsLeft.map((r) => r.reporter_id), [null]);
      const [chAfter] = await sql<{ created_by: string | null }[]>`
        select created_by from public.challenges where id = ${ch!.id}`;
      assertEquals(chAfter?.created_by, null);
      // Clean up the surviving challenge so no orphan row remains after the test.
      await sql`delete from public.challenges where id = ${ch!.id}`;
      // The reply can be lost on the way back; asking again must not fail with a 500.
      const again = await del(u.token, { confirm: 'delete' });
      assertEquals([200, 401].includes(again.status), true, String(again.status));
      await again.body?.cancel();
      // And deleting a user who is already gone counts as done.
      assertEquals(await adminDeleteUser(SUPABASE_URL, SECRET_KEY)(u.id), true);
    });

    await t.step('D58: a new account with no consent can be deleted (Cancel)', async () => {
      const u = await newUser({ consent: false });
      const res = await del(u.token, { confirm: 'delete' });
      assertEquals(res.status, 200);
      await res.body?.cancel();
      assertEquals((await counts(u.id))['auth.users'], 0);
    });

    await t.step('R28: signing up again with the same account starts from zero', async () => {
      const email = `again-${crypto.randomUUID()}@test.local`;
      const first = await newUser({ email });
      await ok(await handleSync(request(first.token, body([result(1)])), deps()));
      const res = await del(first.token, { confirm: 'delete' });
      assertEquals(res.status, 200);
      await res.body?.cancel();
      const again = await newUser({ email });
      assertEquals(again.id === first.id, false);
      const fresh = await counts(again.id);
      // Only the new account and its empty profile exist: no lessons, days, streak or courses.
      assertEquals(
        Object.entries(fresh)
          .filter(([, n]) => n > 0)
          .map(([t]) => t),
        ['auth.users', 'profiles'],
      );
      const [profile] = await sql<{ consented: boolean }[]>`
        select consent_learning_data_at is not null as consented from public.profiles
         where user_id = ${again.id}`;
      assertEquals(profile?.consented, true); // newUser gives consent, as S11 would
      assertEquals(none(await counts(first.id)), true);
    });

    await t.step(
      'R28: nothing is deleted without the confirmation, a token, or for anyone else',
      async () => {
        const a = await newUser();
        const b = await newUser();
        for (const bad of [{}, { confirm: 'yes' }, { confirm: 'delete', userId: b.id }]) {
          const res = await del(a.token, bad);
          assertEquals(res.status, 400);
          await res.body?.cancel();
        }
        const anon = await del(null, { confirm: 'delete' });
        assertEquals(anon.status, 401);
        await anon.body?.cancel();
        assertEquals(
          [(await counts(a.id))['auth.users'], (await counts(b.id))['auth.users']],
          [1, 1],
        );
      },
    );

    await t.step(
      'R28: challenge_members are cleared in challenge-ID lock order before auth deletion (no deadlock with leave)',
      async () => {
        const creator = await newUser();
        const invitee = await newUser();
        const [ch] = await sql<{ id: string }[]>`
          insert into public.challenges (created_by, target_points, starts_at, ends_at)
          values (${creator.id}, 20, now(), now() + interval '7 days')
          returning id`;
        await sql`insert into public.challenge_members (challenge_id, user_id, status, joined_at)
                  values (${ch!.id}, ${creator.id}, 'joined', now()),
                         (${ch!.id}, ${invitee.id}, 'invited', null)`;

        // 1. Verify membership rows are removed before deleteUser runs.
        let membersBeforeAuthDelete = -1;
        const res = await handleDeleteAccount(request(invitee.token, { confirm: 'delete' }), {
          authenticate: supabaseAuthenticator(SUPABASE_URL, ANON_KEY),
          clearChallenges: clearChallengeMembers(sql),
          deleteUser: async (uid) => {
            const [row] = await sql<{ n: number }[]>`
              select count(*)::int as n from public.challenge_members where user_id = ${uid}`;
            membersBeforeAuthDelete = row?.n ?? -1;
            return await adminDeleteUser(SUPABASE_URL, SECRET_KEY)(uid);
          },
        });
        assertEquals(res.status, 200);
        await res.body?.cancel();
        assertEquals(membersBeforeAuthDelete, 0);

        // 2. Concurrent creator leave + another invitee delete-account completes without deadlock.
        const invitee2 = await newUser();
        await sql`insert into public.challenge_members (challenge_id, user_id, status, joined_at)
                  values (${ch!.id}, ${invitee2.id}, 'invited', null)`;
        const [leaveRes, delRes] = await Promise.all([
          handleAuthenticated(
            request(creator.token, { action: 'leave', challengeId: ch!.id }),
            deps(),
            ChallengesSchema,
            runChallenges,
          ),
          del(invitee2.token, { confirm: 'delete' }),
        ]);
        assertEquals(leaveRes.status, 200);
        assertEquals(delRes.status, 200);
        await leaveRes.body?.cancel();
        await delRes.body?.cancel();
        const remaining = await sql`select 1 from public.challenges where id = ${ch!.id}`;
        assertEquals(remaining.length, 0);
      },
    );
  } finally {
    await cleanUp();
  }
});
