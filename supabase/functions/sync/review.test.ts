import { assertEquals } from 'jsr:@std/assert@1.0.19';

import { handleSync } from './handler.ts';
import {
  body,
  cleanUp,
  COURSE,
  deps,
  exerciseId,
  lessonId,
  newUser,
  NOW,
  ok,
  practice,
  request,
  result,
  seedCatalog,
  sql,
} from '../_shared/test_support.ts';

/* The review queue on the server (R16–R20, D8, D11, D15, D17, D64), against the local database.
   Run with npm run functions:test. */

const opts = { sanitizeOps: false, sanitizeResources: false };
const sync = (token: string, payload: unknown, now: string = NOW) =>
  handleSync(request(token, payload), deps(now));
/** D101: a result the server can't read is refused on its own: not judged, not stored. */
async function refusedAlone(res: Response, id: string) {
  const reply = await ok(res);
  assertEquals([reply.verdicts, reply.unreadable], [[], [id]]);
}
const daysAfter = (iso: string, d: number) =>
  new Date(Date.parse(iso) + d * 86_400_000).toISOString();
const item = (n: number, e: number, level: number, dueDate: string) => ({
  exerciseId: exerciseId(n, e),
  courseId: COURSE,
  lessonId: lessonId(n),
  level,
  dueDate,
});

Deno.test({ name: 'sync: review queue', ...opts }, async (t) => {
  await seedCatalog();
  try {
    await t.step(
      'R16, D15, D64: a wrong lesson answer is queued at level 1, due tomorrow; the first sync gets the whole queue',
      async () => {
        const u = await newUser();
        const res = await ok(await sync(u.token, body([result(1, { wrong: [exerciseId(1, 2)] })])));
        assertEquals(res.review, {
          cursor: 1,
          full: true,
          items: [item(1, 2, 1, '2027-01-21')],
          deleted: [],
        });
        // R20: not due yet today.
        assertEquals(res.state.reviewDueToday, 0);
      },
    );

    await t.step(
      'R17, R18, R19: due the next day; right in Practice pushes it to 3 days, then 7',
      async () => {
        const u = await newUser();
        await ok(await sync(u.token, body([result(1, { wrong: [exerciseId(1, 2)] })])));
        const day2 = daysAfter(NOW, 1);
        const due = await ok(await sync(u.token, body([], 'Asia/Yerevan', 1), day2));
        assertEquals(due.state.reviewDueToday, 1);
        assertEquals(due.review, { cursor: 1, full: false, items: [], deleted: [] });

        const right = [{ exerciseId: exerciseId(1, 2), correct: true }];
        const first = await ok(
          await sync(u.token, body([practice(right, { now: day2 })], 'Asia/Yerevan', 1), day2),
        );
        assertEquals(
          first.verdicts.map((v) => v.status),
          ['accepted'],
        );
        assertEquals(first.review.items, [item(1, 2, 2, '2027-01-24')]);
        assertEquals(first.state.reviewDueToday, 0);

        const day5 = daysAfter(NOW, 4);
        const second = await ok(
          await sync(u.token, body([practice(right, { now: day5 })], 'Asia/Yerevan', 2), day5),
        );
        assertEquals(second.review.items, [item(1, 2, 3, '2027-01-31')]);
      },
    );

    await t.step('R17: wrong in Practice goes back to level 1, due the next day', async () => {
      const u = await newUser();
      await ok(await sync(u.token, body([result(1, { wrong: [exerciseId(1, 3)] })])));
      const day2 = daysAfter(NOW, 1);
      const right = [{ exerciseId: exerciseId(1, 3), correct: true }];
      await ok(await sync(u.token, body([practice(right, { now: day2 })]), day2));
      const day5 = daysAfter(NOW, 4);
      const wrong = [{ exerciseId: exerciseId(1, 3), correct: false }];
      const res = await ok(await sync(u.token, body([practice(wrong, { now: day5 })]), day5));
      assertEquals(res.review.items, [item(1, 3, 1, '2027-01-25')]);
    });

    await t.step('R19, D8: Practice minutes count toward the goal and the streak', async () => {
      const u = await newUser();
      const six = [1, 2, 3, 4, 5, 6].map((e) => ({ exerciseId: exerciseId(1, e), correct: true }));
      const res = await ok(
        await sync(
          u.token,
          body([
            result(1, { minutesAgo: 30, wrong: six.map((a) => a.exerciseId) }),
            result(2, { minutesAgo: 20 }),
            practice(six),
          ]),
        ),
      );
      assertEquals(
        res.verdicts.map((v) => [v.status, v.minutes]),
        [
          ['accepted', 4],
          ['accepted', 4],
          ['accepted', 2],
        ],
      );
      assertEquals(res.state.todayMinutes, 10);
      assertEquals(res.state.goalMetToday, true);
      assertEquals(res.state.streak.current, 1);
    });

    await t.step('D10, D11: a Practice session that is too fast adds no minutes', async () => {
      const u = await newUser();
      const six = [1, 2, 3, 4, 5, 6].map((e) => ({ exerciseId: exerciseId(1, e), correct: true }));
      const res = await ok(await sync(u.token, body([practice(six, { seconds: 10 })])));
      assertEquals(
        res.verdicts.map((v) => [v.status, v.flags, v.minutes]),
        [['progress_only', ['too_fast'], 0]],
      );
    });

    await t.step('D11: a rejected lesson changes no review item', async () => {
      const u = await newUser();
      // Lesson 5 is still locked.
      const res = await ok(await sync(u.token, body([result(5, { wrong: [exerciseId(5, 1)] })])));
      assertEquals(
        res.verdicts.map((v) => v.status),
        ['rejected'],
      );
      assertEquals(res.review, { cursor: 0, full: true, items: [], deleted: [] });
    });

    await t.step('D17: a wrong ID that is not in the lesson is ignored', async () => {
      const u = await newUser();
      const res = await ok(
        await sync(u.token, body([result(1, { wrong: ['not-an-exercise', exerciseId(2, 1)] })])),
      );
      assertEquals(res.review.items, []);
    });

    await t.step(
      'D17, D64: a removed exercise is deleted; with its cursor a phone gets only the changes',
      async () => {
        const u = await newUser();
        const first = await ok(
          await sync(u.token, body([result(1, { wrong: [exerciseId(1, 1), exerciseId(1, 4)] })])),
        );
        assertEquals(first.review.cursor, 2);
        const kept = [1, 2, 3, 5, 6].map((e) => exerciseId(1, e));
        await sql`update public.lessons_catalog set exercise_ids = ${kept}::text[]
                   where lesson_id = ${lessonId(1)}`;
        try {
          const res = await ok(await sync(u.token, body([], 'Asia/Yerevan', 2)));
          assertEquals(res.review, {
            cursor: 3,
            full: false,
            items: [],
            deleted: [exerciseId(1, 4)],
          });
          // A phone that has seen nothing gets the whole queue, without the deleted item.
          const fresh = await ok(await sync(u.token, body([])));
          assertEquals(fresh.review.items, [item(1, 1, 1, '2027-01-21')]);
          assertEquals(fresh.review.full, true);
        } finally {
          await seedCatalog();
        }
      },
    );

    await t.step('D64: a cursor the server never gave returns the whole queue', async () => {
      const u = await newUser();
      await ok(await sync(u.token, body([result(1, { wrong: [exerciseId(1, 2)] })])));
      const res = await ok(await sync(u.token, body([], 'Asia/Yerevan', 99)));
      assertEquals(res.review, {
        cursor: 1,
        full: true,
        items: [item(1, 2, 1, '2027-01-21')],
        deleted: [],
      });
    });

    await t.step('R20: removed courses are not counted as due', async () => {
      const u = await newUser();
      await ok(await sync(u.token, body([result(1, { wrong: [exerciseId(1, 2)] })])));
      await sql`update public.course_enrollment set active = false where user_id = ${u.id}`;
      const res = await ok(await sync(u.token, body([]), daysAfter(NOW, 1)));
      assertEquals(res.state.reviewDueToday, 0);
      assertEquals(res.review.items.length, 1);
    });

    await t.step('D64: a Practice result answers each item once', async () => {
      const u = await newUser();
      const twice = { exerciseId: exerciseId(1, 1), correct: true };
      const bad = practice([twice, twice]);
      await refusedAlone(await sync(u.token, body([bad])), bad.clientResultId);
    });

    await t.step('R19: a Practice answer about an item not due yet changes nothing', async () => {
      const u = await newUser();
      await ok(await sync(u.token, body([result(1, { wrong: [exerciseId(1, 2)] })])));
      const early = [{ exerciseId: exerciseId(1, 2), correct: true }];
      const res = await ok(await sync(u.token, body([practice(early)])));
      assertEquals(
        res.verdicts.map((v) => v.status),
        ['accepted'],
      );
      assertEquals(res.review.items, [item(1, 2, 1, '2027-01-21')]);
    });

    await t.step('D8: a Practice result needs one answer per item', async () => {
      const u = await newUser();
      const bad = {
        ...practice([{ exerciseId: exerciseId(1, 1), correct: true }]),
        exerciseCount: 3,
      };
      await refusedAlone(await sync(u.token, body([bad])), bad.clientResultId);
    });

    await t.step('D10, D71: an empty Practice result is refused', async () => {
      const u = await newUser();
      const empty = practice([]);
      await refusedAlone(await sync(u.token, body([empty])), empty.clientResultId);
    });
  } finally {
    await cleanUp();
  }
});
