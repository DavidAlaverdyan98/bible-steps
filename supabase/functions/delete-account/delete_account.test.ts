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
import { handleSync } from '../sync/handler.ts';
import { adminDeleteUser } from './admin.ts';
import { handleDeleteAccount } from './handler.ts';

/* delete-account against the local Supabase (R28, D58). */

const opts = { sanitizeOps: false, sanitizeResources: false };
const del = (token: string | null, payload: unknown) =>
  handleDeleteAccount(request(token, payload), {
    authenticate: supabaseAuthenticator(SUPABASE_URL, ANON_KEY),
    deleteUser: adminDeleteUser(SUPABASE_URL, SECRET_KEY),
  });

/**
 * Every public table that points at a user (at auth.users or at a profile), from the database's
 * own foreign keys (R28). Step 4 note: privacy.md keeps reports with the reporter set to null, so
 * that one foreign key will be an explicit exception here, not a cascade.
 */
async function userTables() {
  return await sql<{ tbl: string; col: string; cascades: boolean }[]>`
    select c.conrelid::regclass::text as tbl, a.attname as col, c.confdeltype = 'c' as cascades
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
     where c.contype = 'f'
       and c.confrelid in ('auth.users'::regclass, 'public.profiles'::regclass)
       and c.connamespace = 'public'::regnamespace
     order by 1`;
}

/** Rows of this user in auth.users and in every public table that points at a user. */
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
    out[tbl] = row?.n ?? -1;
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
      assertEquals(
        linked.map((l) => l.tbl),
        columns.map((c) => c.tbl),
      );
      assertEquals(
        linked.every((l) => l.cascades && l.col === 'user_id'),
        true,
      );
    });

    await t.step('R28: deleting removes the user and every row of theirs', async () => {
      const u = await newUser();
      // A wrong answer fills review_items too (Step 3).
      const lesson = result(1, { wrong: [exerciseId(1, 1)] });
      await ok(await handleSync(request(u.token, body([lesson])), deps()));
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
  } finally {
    await cleanUp();
  }
});
