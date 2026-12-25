import { assertEquals } from 'jsr:@std/assert@1.0.19';

import type { ChallengeSummary } from '../_shared/challenges.ts';
import {
  body,
  cleanUp,
  deps,
  exerciseId,
  NOW,
  ok,
  practice,
  request,
  result,
  seedCatalog,
  sql,
} from '../_shared/test_support.ts';
import { handleSync } from '../sync/handler.ts';
import { CHALLENGE_STEPS, type ChallengeSteps } from '../sync/challenge_steps.ts';
import { runSync } from '../sync/run.ts';
import type { ResultPayload } from '../sync/schema.ts';
import { befriend, create, join, list, person, plusHours, type User } from './test_helpers.ts';

/* Challenge points through sync (R29, R39, D21, D78): only server-accepted first completions and
   Practice sessions of at least 6 items, finished inside the week after joining. */

const opts = { sanitizeOps: false, sanitizeResources: false };

async function sync(u: User, results: ResultPayload[], now: string = NOW) {
  return await ok(await handleSync(request(u.token, body(results)), deps(now)));
}

const items = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ exerciseId: exerciseId(1, (i % 6) + 1), correct: true }));

async function points(challengeId: string, u: User): Promise<number> {
  const [row] = await sql<{ points: number }[]>`
    select points from public.challenge_members
     where challenge_id = ${challengeId} and user_id = ${u.id}`;
  return row?.points ?? -1;
}

const mine = (c: ChallengeSummary | undefined) => c?.members.find((m) => m.isMe)?.points;

Deno.test({ name: 'challenge points', ...opts }, async (t) => {
  await seedCatalog();
  try {
    await t.step(
      'R39, D21, D78: accepted first completions and Practice of 6+ items, after joining',
      async () => {
        const a = await person('a');
        const b = await person('b');
        await befriend(a, b);
        const start = plusHours(NOW, -3);
        const made = await create(a, [b], start);
        await join(b, made.id, plusHours(NOW, -2));

        const reply = await sync(b, [
          // Finished after the start but before B joined: no point.
          result(1, { minutesAgo: 150 }),
          // A first completion after joining: 1 point.
          result(2, { minutesAgo: 60 }),
          // Repeating it: no point (R39, D9).
          result(2, { minutesAgo: 50 }),
          // Too fast: progress_only, no point (D11).
          result(3, { minutesAgo: 40, seconds: 29 }),
          // Practice: 6 items count, 5 don't (D78).
          practice(items(6)),
          practice(items(5)),
        ]);
        assertEquals(
          reply.verdicts.map((v) => v.status),
          ['accepted', 'accepted', 'accepted', 'progress_only', 'accepted', 'accepted'],
        );
        assertEquals(await points(made.id, b), 2);
        const [summary] = reply.state.challenges ?? [];
        assertEquals([summary?.id, mine(summary), summary?.total], [made.id, 2, 2]);

        // Sending the same results again never counts twice (D13).
        const again = await sync(b, []);
        assertEquals(mine(again.state.challenges?.[0]), 2);
        assertEquals(await points(made.id, b), 2);
      },
    );

    await t.step('R39: a lesson first finished too fast earns no point when redone', async () => {
      const a = await person('a');
      const b = await person('b');
      await befriend(a, b);
      const made = await create(a, [b], plusHours(NOW, -3));
      await join(b, made.id, plusHours(NOW, -3));
      await sync(b, [result(1, { minutesAgo: 60, seconds: 20 }), result(1, { minutesAgo: 30 })]);
      assertEquals(await points(made.id, b), 0);
    });

    await t.step('D78: reaching the target completes the challenge once', async () => {
      const a = await person('a');
      const b = await person('b');
      await befriend(a, b);
      const made = await create(a, [b], plusHours(NOW, -3));
      await join(b, made.id, plusHours(NOW, -3));
      await sql`update public.challenges set target_points = 2 where id = ${made.id}`;
      const first = await sync(b, [result(1, { minutesAgo: 60 })]);
      assertEquals(first.state.challenges?.[0]?.status, 'active');
      const second = await sync(a, [result(1, { minutesAgo: 30 })]);
      assertEquals(second.state.challenges?.[0]?.status, 'completed');
      assertEquals(second.state.challenges?.[0]?.total, 2);
      // More points after it is complete change nothing but the total.
      const third = await sync(b, [result(2, { minutesAgo: 20 })]);
      assertEquals(
        [third.state.challenges?.[0]?.status, third.state.challenges?.[0]?.total],
        ['completed', 3],
      );
    });

    await t.step('D78: two members finishing at the same moment both count', async () => {
      const a = await person('a');
      const b = await person('b');
      await befriend(a, b);
      const made = await create(a, [b], plusHours(NOW, -3));
      await join(b, made.id, plusHours(NOW, -3));
      await sql`update public.challenges set target_points = 2 where id = ${made.id}`;
      await Promise.all([
        sync(a, [result(1, { minutesAgo: 30 })]),
        sync(b, [result(1, { minutesAgo: 30 })]),
      ]);
      const [c] = await list(a);
      assertEquals([c?.status, c?.total], ['completed', 2]);
    });

    await t.step(
      'D78, R31: results from the week still count up to 48 hours after it',
      async () => {
        const a = await person('a');
        const b = await person('b');
        await befriend(a, b);
        const start = plusHours(NOW, -7 * 24 - 10);
        const made = await create(a, [b], start);
        await join(b, made.id, start);
        // Ended 10 hours ago; a lesson finished 11 hours ago arrives now.
        await sync(b, [result(1, { minutesAgo: 11 * 60 })]);
        assertEquals(await points(made.id, b), 1);
        // One finished after the end earns nothing.
        await sync(b, [result(2, { minutesAgo: 60 })]);
        assertEquals(await points(made.id, b), 1);
      },
    );

    await t.step('D78: a member who left keeps their points and is not recounted', async () => {
      const a = await person('a');
      const b = await person('b');
      await befriend(a, b);
      const made = await create(a, [b], plusHours(NOW, -3));
      await join(b, made.id, plusHours(NOW, -3));
      await sync(b, [result(1, { minutesAgo: 60 })]);
      await sql`update public.challenge_members set status = 'left'
                 where challenge_id = ${made.id} and user_id = ${b.id}`;
      await sync(b, [result(2, { minutesAgo: 30 })]);
      assertEquals(await points(made.id, b), 1);
      const [forA] = await list(a);
      assertEquals(forA?.total, 1);
    });

    await t.step(
      'R29, D78: a failing challenge step never undoes accepted results or fails the sync',
      async () => {
        const a = await person('a');
        const b = await person('b');
        await befriend(a, b);
        const made = await create(a, [b], plusHours(NOW, -3));
        await join(b, made.id, plusHours(NOW, -3));
        // Each step does its real work, then hits a real SQL error (which aborts its statements).
        const failing: ChallengeSteps = {
          recount: async (tx, userId, now) => {
            await CHALLENGE_STEPS.recount(tx, userId, now);
            await tx`select 1 / 0`;
            return [];
          },
          notices: async (tx) => {
            await tx`select 1 / 0`;
            return [];
          },
          summaries: async (tx) => {
            await tx`select 1 / 0`;
            return [];
          },
        };
        const outcome = await sql.begin((tx) =>
          runSync(tx, b.id, body([result(1, { minutesAgo: 60 })]), NOW, failing),
        );
        if (!outcome.ok) throw new Error(outcome.code);
        const reply = outcome.response;
        assertEquals(
          reply.verdicts.map((v) => v.status),
          ['accepted'],
        );
        assertEquals(reply.state.todayMinutes > 0, true);
        assertEquals('challenges' in reply.state, false);
        // The recount was undone with its savepoint; the result itself was saved.
        assertEquals(await points(made.id, b), 0);
        const [saved] = await sql<{ n: number }[]>`
          select count(*)::int as n from public.lesson_results where user_id = ${b.id}`;
        assertEquals(saved?.n, 1);

        // The next normal sync recounts from the stored result.
        const next = await sync(b, []);
        assertEquals(mine(next.state.challenges?.[0]), 1);
      },
    );
  } finally {
    await cleanUp();
  }
});
