import { assertEquals } from 'jsr:@std/assert@1.0.19';

import {
  body,
  cleanUp,
  deps,
  lessonId,
  newUser,
  NOW,
  ok,
  request,
  result,
  seedCatalog,
  sql,
} from '../_shared/test_support.ts';
import { befriend, create, join, person, plusHours } from '../challenges/test_helpers.ts';
import { handleSync } from './handler.ts';

/* D104: lessons made on the phone before its account existed count in full (no 48-hour window)
   while the account is at most 7 days old and the lesson at most 365 days old. Everyone else keeps
   R31/D12. The creation time is the profile's own (the server's). */

const opts = { sanitizeOps: false, sanitizeResources: false };
const DAY = 24 * 60;
const sync = (token: string, payload: unknown, now: string = NOW) =>
  handleSync(request(token, payload), deps(now));
const ago = (minutes: number) => new Date(Date.parse(NOW) - minutes * 60_000).toISOString();

async function createdAt(userId: string, at: string): Promise<void> {
  await sql`update public.profiles set created_at = ${at} where user_id = ${userId}`;
}

/** Lessons 1–5, one a day from 4 days ago to an hour ago (the last two within 48 hours). */
const fiveDays = () => [
  result(1, { minutesAgo: 4 * DAY }),
  result(2, { minutesAgo: 3 * DAY }),
  result(3, { minutesAgo: 2 * DAY + 60 }),
  result(4, { minutesAgo: DAY }),
  result(5, { minutesAgo: 60 }),
];

Deno.test({ name: 'sync: lessons from before the account (D104)', ...opts }, async (t) => {
  await seedCatalog();
  try {
    await t.step('D104: a new account keeps every day learned before it', async () => {
      const u = await newUser();
      await createdAt(u.id, ago(30));
      const res = await ok(await sync(u.token, body(fiveDays())));
      assertEquals(
        res.verdicts.map((v) => [v.status, v.flags, v.minutes]),
        Array.from({ length: 5 }, () => ['accepted', ['before_account'], 4]),
      );
      assertEquals(res.state.streak.current, 5);
      assertEquals(
        res.state.days.map((d) => [d.date, d.minutes]),
        [
          ['2027-01-16', 4],
          ['2027-01-17', 4],
          ['2027-01-18', 4],
          ['2027-01-19', 4],
          ['2027-01-20', 4],
        ],
      );
      assertEquals(res.state.courses[0]?.currentLessonId, lessonId(6));
    });

    await t.step(
      'D104, R31: an existing account (made 10 days ago): old lessons unlock, no old days',
      async () => {
        const u = await newUser();
        await createdAt(u.id, ago(10 * DAY));
        const res = await ok(await sync(u.token, body(fiveDays())));
        assertEquals(
          res.verdicts.map((v) => [v.status, v.flags, v.minutes]),
          [
            ['progress_only', ['late'], 0],
            ['progress_only', ['late'], 0],
            ['progress_only', ['late'], 0],
            ['accepted', [], 4],
            ['accepted', [], 4],
          ],
        );
        assertEquals(res.state.streak.current, 2);
        assertEquals(res.state.courses[0]?.currentLessonId, lessonId(6));
      },
    );

    await t.step('D104: the exception ends 7 days after the account was made', async () => {
      const u = await newUser();
      await createdAt(u.id, ago(7 * DAY + 1));
      const res = await ok(await sync(u.token, body([result(1, { minutesAgo: 10 * DAY })])));
      assertEquals(
        res.verdicts.map((v) => [v.status, v.flags]),
        [['progress_only', ['late']]],
      );
    });

    await t.step('D104: a lesson older than 365 days is late, as usual', async () => {
      const u = await newUser();
      await createdAt(u.id, ago(30));
      const res = await ok(await sync(u.token, body([result(1, { minutesAgo: 366 * DAY })])));
      assertEquals(
        res.verdicts.map((v) => [v.status, v.flags]),
        [['progress_only', ['late']]],
      );
    });

    await t.step(
      'D104, D13: sending stopped midway goes on later; nothing counts twice, also after 7 days',
      async () => {
        const u = await newUser();
        await createdAt(u.id, ago(30));
        const all = fiveDays();
        // The first upload got through; the reply was lost (offline, app closed).
        await ok(await sync(u.token, body(all.slice(0, 2))));
        // Later the phone sends everything that has no verdict yet, the first two included.
        const later = plusHours(NOW, 2);
        const res = await ok(await sync(u.token, body(all), later));
        assertEquals(
          res.verdicts.map((v) => [v.status, v.minutes]),
          Array.from({ length: 5 }, () => ['accepted', 4]),
        );
        assertEquals(res.state.totals.lessons, 5);
        assertEquals(res.state.totals.minutes, 20);
        const [count] = await sql<{ n: number }[]>`
          select count(*)::int as n from public.lesson_results where user_id = ${u.id}`;
        assertEquals(count?.n, 5);
        // Sent once more when the window has closed: the first verdicts, never "late".
        const again = await ok(await sync(u.token, body(all), plusHours(NOW, 9 * 24)));
        assertEquals(again.verdicts, res.verdicts);
      },
    );

    await t.step('D104: a lesson from before the account never earns a challenge point', async () => {
      const a = await person('a');
      const b = await person('b');
      await befriend(a, b);
      const made = await create(a, [b], plusHours(NOW, -3));
      await join(b, made.id, plusHours(NOW, -2));
      // Impossible on a real phone (B joined before the account existed), so the guard is tested
      // directly: the lesson finished after joining, but before the account's creation time.
      await createdAt(b.id, ago(30));
      const res = await ok(await sync(b.token, body([result(1, { minutesAgo: 60 })])));
      assertEquals(res.verdicts[0]?.flags, ['before_account']);
      const [row] = await sql<{ points: number }[]>`
        select points from public.challenge_members
         where challenge_id = ${made.id} and user_id = ${b.id}`;
      assertEquals(row?.points, 0);
    });

    await t.step('D104: days learned before the account stay in its history', async () => {
      const u = await newUser();
      await createdAt(u.id, ago(30));
      const res = await ok(
        await sync(
          u.token,
          body([result(1, { minutesAgo: 3 * DAY }), result(2, { minutesAgo: 2 * DAY + 60 })]),
        ),
      );
      assertEquals(res.state.days.length, 2);
      // Yesterday and today missing: the streak has ended, but the days are kept.
      assertEquals(res.state.streak.longest, 2);
    });
  } finally {
    await cleanUp();
  }
});
