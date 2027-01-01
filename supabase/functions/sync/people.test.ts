import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { handleSync } from './handler.ts';
import {
  body,
  cleanUp,
  deps,
  newUser,
  NOW,
  ok,
  practice,
  request,
  result,
  seedCatalog,
  sql,
} from '../_shared/test_support.ts';

/* People of the Bible (D98) through the sync function, against the local database: its own
   course, one level per person, each person opening on its own. Two sample people, at levels
   far from any real person so the real catalog is never touched: Adam (801) and Noah (802),
   two lessons each. */

const opts = { sanitizeOps: false, sanitizeResources: false };
const sync = (token: string, payload: unknown, now = NOW) =>
  handleSync(request(token, payload), deps(now));
const PEOPLE = 'bible-people';
const ADAM = 801;
const NOAH = 802;
const pp = (level: number, n: number) => `pp-${level}-0${n}`;
const SAMPLE = [pp(ADAM, 1), pp(ADAM, 2), pp(NOAH, 1), pp(NOAH, 2)];

/** A result for a sample person's lesson (the shared helper makes the test course's). */
function person(
  level: number,
  n: number,
  o: { minutesAgo?: number; wrong?: string[]; now?: string } = {},
) {
  return { ...result(1, o), courseId: PEOPLE, lessonId: pp(level, n) };
}

async function seedPeople(): Promise<void> {
  for (const id of SAMPLE) {
    const [, level, position] = id.split('-');
    const ids = [1, 2, 3, 4, 5, 6].map((e) => `${id}-e${e}`);
    await sql`
      insert into public.lessons_catalog
        (lesson_id, course_id, level, position, est_minutes, exercise_count, exercise_ids, version,
         status)
      values (${id}, ${PEOPLE}, ${Number(level)}, ${Number(position)}, 4, 6, ${ids}::text[], 1,
              'approved')
      on conflict (lesson_id) do update
        set est_minutes = 4, exercise_count = 6, exercise_ids = excluded.exercise_ids`;
  }
}

/** D108: a verified Bible Heroes period for this account, from a day before NOW for 30 days. */
async function subscribe(userId: string, start = '2027-01-19T12:00:00.000Z'): Promise<void> {
  const [row] = await sql<{ id: string }[]>`
    insert into admin.heroes_subscriptions
      (user_id, store, is_test, purchase_id, plan, status, renews, paid_until, checked_at)
    values (${userId}, 'google', true, ${'people-test-' + crypto.randomUUID()}, 'monthly', 'active', true,
            '2027-02-19T12:00:00.000Z', ${NOW})
    returning id`;
  await sql`insert into admin.heroes_subscription_periods (subscription_id, order_id, starts_at, ends_at)
    values (${row!.id}, 'people-test', ${start}, '2027-02-19T12:00:00.000Z')`;
}

Deno.test({ name: 'sync: People of the Bible (D98)', ...opts }, async (t) => {
  await seedCatalog();
  await seedPeople();
  try {
    await t.step("D98: every person's first lesson is accepted and counted", async () => {
      const u = await newUser();
      const res = await ok(
        await sync(u.token, body([person(ADAM, 1, { minutesAgo: 30 }), person(NOAH, 1)])),
      );
      assertEquals(
        res.verdicts.map((v) => [v.status, v.flags, v.minutes]),
        [
          ['accepted', [], 4],
          ['accepted', [], 4],
        ],
      );
      assertEquals(res.state.todayMinutes, 8);
      assertEquals(res.state.streak.current, 1);
      assertEquals(res.state.totals.lessons, 2);
    });

    await t.step(
      "D98: a person's next lesson waits for the one before; people never open each other",
      async () => {
        const u = await newUser();
        await subscribe(u.id);
        const res = await ok(
          await sync(u.token, body([person(ADAM, 1, { minutesAgo: 30 }), person(NOAH, 2)])),
        );
        assertEquals(
          res.verdicts.map((v) => [v.status, v.flags]),
          [
            ['accepted', []],
            ['rejected', ['locked']],
          ],
        );
        const next = await ok(await sync(u.token, body([person(ADAM, 2)])));
        assertEquals(
          next.verdicts.map((v) => v.status),
          ['accepted'],
        );
      },
    );

    await t.step(
      'D98, D48: an offline chain sent newest first is judged oldest first',
      async () => {
        const u = await newUser();
        await subscribe(u.id);
        const res = await ok(
          await sync(
            u.token,
            body([person(NOAH, 2, { minutesAgo: 10 }), person(NOAH, 1, { minutesAgo: 30 })]),
          ),
        );
        assertEquals(
          res.verdicts.map((v) => v.status),
          ['accepted', 'accepted'],
        );
      },
    );

    await t.step('D108: a paid lesson counts only inside a paid period; the free one always', async () => {
      const u = await newUser();
      const none = await ok(
        await sync(u.token, body([person(NOAH, 1, { minutesAgo: 30 }), person(NOAH, 2, { minutesAgo: 20 })])),
      );
      assertEquals(none.verdicts.map((v) => [v.status, v.flags]), [['accepted', []], ['rejected', ['heroes_locked']]]);
      // Bought after finishing offline: a result before the paid period still doesn't count.
      await subscribe(u.id, '2027-01-20T11:45:00.000Z');
      const later = await ok(
        await sync(u.token, body([person(NOAH, 2, { minutesAgo: 30 }), person(NOAH, 2, { minutesAgo: 10 })])),
      );
      assertEquals(later.verdicts.map((v) => v.status), ['rejected', 'accepted']);
    });

    await t.step(
      'D98, D41: People of the Bible lessons open nothing in another course',
      async () => {
        const u = await newUser();
        await ok(
          await sync(
            u.token,
            body([person(ADAM, 1, { minutesAgo: 40 }), person(ADAM, 2, { minutesAgo: 30 })]),
          ),
        );
        // The test course is untouched: its second lesson stays locked until its first is done.
        const res = await ok(await sync(u.token, body([result(2, { minutesAgo: 20 }), result(1)])));
        assertEquals(
          res.verdicts.map((v) => [v.status, v.flags]),
          [
            ['rejected', ['locked']],
            ['accepted', []],
          ],
        );
      },
    );

    await t.step('D98, D9: a repeat counts minutes, not a second lesson', async () => {
      const u = await newUser();
      await ok(await sync(u.token, body([person(ADAM, 1, { minutesAgo: 40 })])));
      const res = await ok(await sync(u.token, body([person(ADAM, 1)])));
      assertEquals(
        res.verdicts.map((v) => v.status),
        ['accepted'],
      );
      assertEquals(res.state.totals.lessons, 1);
      assertEquals(res.state.todayMinutes, 8);
    });

    await t.step("D98: Practice counts a person's mistakes like any course's", async () => {
      const u = await newUser();
      const wrong = `${pp(ADAM, 1)}-e1`;
      await ok(await sync(u.token, body([person(ADAM, 1, { wrong: [wrong] })])));
      const later = new Date(Date.parse(NOW) + 24 * 3_600_000).toISOString();
      const next = await ok(await sync(u.token, body([]), later));
      assertEquals(next.state.reviewDueToday, 1);
      const done = await ok(
        await sync(
          u.token,
          body([practice([{ exerciseId: wrong, correct: true }], { now: later })]),
          later,
        ),
      );
      assertEquals(
        done.verdicts.map((v) => [v.status, v.minutes]),
        [['accepted', 1]],
      );
      assertEquals(done.state.reviewDueToday, 0);
    });
  } finally {
    await sql`delete from admin.heroes_subscriptions where purchase_id like 'people-test-%'`;
    // Users and their results go in cleanUp; no foreign key points at the catalog.
    await sql`delete from public.lessons_catalog where lesson_id = any(${SAMPLE}::text[])`;
    await cleanUp();
  }
});
