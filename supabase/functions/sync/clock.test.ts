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

/* D10 (audit issue 8): a result from a phone whose clock is fast is accepted at the server's
   time with the review flag `future_clock`, and counts like any other: it unlocks the next lesson,
   adds minutes and a streak day, and earns a challenge point. A resend keeps its first day (D13). */

const opts = { sanitizeOps: false, sanitizeResources: false };
const sync = (token: string, payload: unknown, now: string = NOW) =>
  handleSync(request(token, payload), deps(now));

Deno.test({ name: 'sync: a fast phone clock (D10)', ...opts }, async (t) => {
  await seedCatalog();
  try {
    await t.step('D10, D16: a future_clock lesson unlocks the next lesson', async () => {
      const u = await newUser();
      const res = await ok(await sync(u.token, body([result(1, { minutesAgo: -10 })])));
      assertEquals(
        res.verdicts.map((v) => [v.status, v.flags]),
        [['accepted', ['future_clock']]],
      );
      assertEquals(res.state.courses[0]?.currentLessonId, lessonId(2));
      assertEquals(res.state.courses[0]?.completedLessonIds, [lessonId(1)]);
      assertEquals(res.state.streak.current, 1);
      // The next lesson is accepted, not refused as locked.
      const next = await ok(
        await sync(u.token, body([result(2, { minutesAgo: 1 })]), plusHours(NOW, 1)),
      );
      assertEquals(
        next.verdicts.map((v) => [v.status, v.flags]),
        [['accepted', []]],
      );
    });

    await t.step('D10, R39: a future_clock lesson earns a challenge point', async () => {
      const a = await person('a');
      const b = await person('b');
      await befriend(a, b);
      const made = await create(a, [b], plusHours(NOW, -3));
      await join(b, made.id, plusHours(NOW, -2));
      const res = await ok(await sync(b.token, body([result(1, { minutesAgo: -10 })])));
      assertEquals(res.verdicts[0]?.flags, ['future_clock']);
      const [row] = await sql<{ points: number }[]>`
        select points from public.challenge_members
         where challenge_id = ${made.id} and user_id = ${b.id}`;
      assertEquals(row?.points, 1);
    });

    await t.step('D10, D13: sent again after midnight, the result keeps its first day', async () => {
      const u = await newUser();
      // 19:55 UTC is 23:55 in Yerevan; the phone, 10 minutes fast, already says 00:05.
      const late = '2027-01-20T19:55:00.000Z';
      const fast = result(1, { now: late, minutesAgo: -10 });
      const first = await ok(await sync(u.token, body([fast]), late));
      assertEquals(
        first.verdicts.map((v) => [v.status, v.localDate, v.minutes]),
        [['accepted', '2027-01-20', 4]],
      );
      // The reply was lost; the phone sends it again at 00:30 the next day.
      const nextDay = '2027-01-20T20:30:00.000Z';
      const again = await ok(await sync(u.token, body([fast]), nextDay));
      assertEquals(again.verdicts, first.verdicts);
      assertEquals(again.state.today, '2027-01-21');
      assertEquals(
        again.state.days.map((d) => [d.date, d.minutes]),
        [['2027-01-20', 4]],
      );
      const rows = await sql<{ finished_at: Date; local_date: string }[]>`
        select finished_at, local_date::text from public.lesson_results where user_id = ${u.id}`;
      assertEquals(
        rows.map((r) => [r.finished_at.toISOString(), r.local_date]),
        [[late, '2027-01-20']],
      );
    });
  } finally {
    await cleanUp();
  }
});
