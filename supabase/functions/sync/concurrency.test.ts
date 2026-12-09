import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { handleSync } from './handler.ts';
import {
  body,
  cleanUp,
  deps,
  newUser,
  ok,
  request,
  result,
  seedCatalog,
  sql,
} from '../_shared/test_support.ts';

/* Two phones of the same user syncing at the same moment (docs/architecture.md, "One
   transaction per sync"): the per-user lock makes the second wait, so nothing counts twice and
   no total is lost. */

const opts = { sanitizeOps: false, sanitizeResources: false };
const sync = (token: string, payload: unknown) => handleSync(request(token, payload), deps());

Deno.test({ name: 'sync: two syncs at the same time', ...opts }, async (t) => {
  await seedCatalog();
  try {
    await t.step(
      'D13: the same results from two phones at once are stored and counted once',
      async () => {
        const u = await newUser();
        const batch = [
          result(1, { minutesAgo: 40 }),
          result(2, { minutesAgo: 30 }),
          result(3, { minutesAgo: 20 }),
        ];
        const [a, b] = await Promise.all([sync(u.token, body(batch)), sync(u.token, body(batch))]);
        const [ra, rb] = [await ok(a), await ok(b)];
        assertEquals(ra.verdicts, rb.verdicts);
        assertEquals([ra.state.todayMinutes, rb.state.todayMinutes], [12, 12]);
        const stored = await sql`select 1 from public.lesson_results where user_id = ${u.id}`;
        assertEquals(stored.length, 3);
      },
    );

    await t.step("R29: a sync waits while another transaction holds this user's lock", async () => {
      const u = await newUser();
      let finished = false;
      let pending: Promise<Response> | null = null;
      await sql.begin(async (tx) => {
        // Stands in for another phone's sync that is still running.
        await tx`select pg_advisory_xact_lock(hashtextextended(${u.id}::text, 0))`;
        pending = sync(u.token, body([result(1)])).then((r) => {
          finished = true;
          return r;
        });
        await new Promise((r) => setTimeout(r, 700));
        assertEquals(finished, false, 'the sync must wait for the lock');
      });
      if (pending === null) throw new Error('sync not started');
      const res = await ok(await pending);
      assertEquals(res.state.todayMinutes, 4);
    });

    await t.step('R29: different results from two phones at once are both counted', async () => {
      const u = await newUser();
      await ok(await sync(u.token, body([result(1, { minutesAgo: 50 })])));
      // Phone A repeats lesson 1 while phone B does lesson 2, at the same moment.
      const results = await Promise.all([
        sync(u.token, body([result(1, { minutesAgo: 20 })])),
        sync(u.token, body([result(2, { minutesAgo: 15 })])),
      ]);
      const totals = await Promise.all(results.map(async (r) => (await ok(r)).state.todayMinutes));
      // Whichever ran second saw both.
      assertEquals(Math.max(...totals), 12);
      const day = await sql<{ minutes: number; goal_met: boolean }[]>`
        select minutes, goal_met from public.daily_activity where user_id = ${u.id}`;
      assertEquals(
        day.map((d) => [d.minutes, d.goal_met]),
        [[12, true]],
      );
    });
  } finally {
    await cleanUp();
  }
});
