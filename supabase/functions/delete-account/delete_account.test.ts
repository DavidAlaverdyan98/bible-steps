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

async function counts(userId: string) {
  const [row] = await sql<
    { users: number; profiles: number; results: number; days: number; streaks: number }[]
  >`
    select (select count(*)::int from auth.users where id = ${userId}) as users,
           (select count(*)::int from public.profiles where user_id = ${userId}) as profiles,
           (select count(*)::int from public.lesson_results where user_id = ${userId}) as results,
           (select count(*)::int from public.daily_activity where user_id = ${userId}) as days,
           (select count(*)::int from public.streaks where user_id = ${userId}) as streaks`;
  return row;
}

Deno.test({ name: 'delete-account', ...opts }, async (t) => {
  await seedCatalog();
  try {
    await t.step('R28: deleting removes the user and every row of theirs', async () => {
      const u = await newUser();
      await ok(await handleSync(request(u.token, body([result(1)])), deps()));
      assertEquals(await counts(u.id), { users: 1, profiles: 1, results: 1, days: 1, streaks: 1 });
      const res = await del(u.token, { confirm: 'delete' });
      assertEquals(res.status, 200);
      assertEquals(await res.json(), { deleted: true });
      assertEquals(await counts(u.id), { users: 0, profiles: 0, results: 0, days: 0, streaks: 0 });
    });

    await t.step('D58: a new account with no consent can be deleted (Cancel)', async () => {
      const u = await newUser({ consent: false });
      const res = await del(u.token, { confirm: 'delete' });
      assertEquals(res.status, 200);
      await res.body?.cancel();
      assertEquals((await counts(u.id))?.users, 0);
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
        assertEquals([(await counts(a.id))?.users, (await counts(b.id))?.users], [1, 1]);
      },
    );
  } finally {
    await cleanUp();
  }
});
