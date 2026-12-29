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

/* People of the Bible (D96) through the sync function, against the local database. The test
   person's lessons sit deep in the test course and out of course order: 9, then 11, then 10. */

const opts = { sanitizeOps: false, sanitizeResources: false };
const sync = (token: string, payload: unknown) => handleSync(request(token, payload), deps());
const PERSON = 'fn-person';
const STORY = [9, 11, 10];

async function mark(userId: string): Promise<string | undefined> {
  const rows = await sql<{ current_lesson_id: string }[]>`
    select current_lesson_id from public.course_enrollment
     where user_id = ${userId} and course_id = ${COURSE}`;
  return rows[0]?.current_lesson_id;
}

Deno.test({ name: 'sync: People of the Bible', ...opts }, async (t) => {
  await seedCatalog();
  await sql`delete from public.people_lessons where person_id = ${PERSON}`;
  for (const [i, n] of STORY.entries()) {
    await sql`insert into public.people_lessons (person_id, position, lesson_id)
              values (${PERSON}, ${i + 1}, ${lessonId(n)})`;
  }
  try {
    await t.step(
      "D96: a new user's first person lesson is accepted, counted once, and adds no course",
      async () => {
        const u = await newUser();
        const res = await ok(await sync(u.token, body([result(9)])));
        assertEquals(
          res.verdicts.map((v) => [v.status, v.flags, v.minutes]),
          [['accepted', [], 4]],
        );
        assertEquals(res.state.todayMinutes, 4);
        assertEquals(res.state.streak.current, 1);
        assertEquals(res.state.totals.lessons, 1);
        // Done everywhere, but the course is not added to the user's courses (R5, R7).
        assertEquals(res.state.courses, []);
        assertEquals(res.state.completedLessonIds, [lessonId(9)]);
        assertEquals(await mark(u.id), undefined);
      },
    );

    await t.step(
      "D96: the person's next lesson opens; the lesson after it on the course road does not",
      async () => {
        const u = await newUser();
        await ok(await sync(u.token, body([result(9, { minutesAgo: 40 })])));
        const res = await ok(
          await sync(u.token, body([result(10, { minutesAgo: 20 }), result(11)])),
        );
        assertEquals(
          res.verdicts.map((v) => [v.status, v.flags]),
          [
            ['rejected', ['locked']], // 10 comes after 11 in the story, and the road is at 1
            ['accepted', []],
          ],
        );
      },
    );

    await t.step('D96, D48: person lessons sent newest first are judged oldest first', async () => {
      const u = await newUser();
      const res = await ok(
        await sync(
          u.token,
          body([
            result(10, { minutesAgo: 10 }),
            result(11, { minutesAgo: 25 }),
            result(9, { minutesAgo: 40 }),
          ]),
        ),
      );
      assertEquals(
        res.verdicts.map((v) => v.status),
        ['accepted', 'accepted', 'accepted'],
      );
      assertEquals(res.state.todayMinutes, 12);
    });

    await t.step(
      'D96, D9: a person lesson done twice counts minutes, not a second lesson',
      async () => {
        const u = await newUser();
        await ok(await sync(u.token, body([result(9, { minutesAgo: 40 })])));
        const res = await ok(await sync(u.token, body([result(9)])));
        assertEquals(
          res.verdicts.map((v) => v.status),
          ['accepted'],
        );
        assertEquals(res.state.totals.lessons, 1);
        const repeat = await sql<{ is_repeat: boolean }[]>`
        select is_repeat from public.lesson_results where user_id = ${u.id} order by finished_at`;
        assertEquals(
          repeat.map((r) => r.is_repeat),
          [false, true],
        );
      },
    );

    await t.step(
      "D96: a lesson done from a person's page never moves the mark past a lesson not done",
      async () => {
        const u = await newUser();
        // The first lesson on the road creates the enrollment (D47), mark on lesson 2.
        await ok(await sync(u.token, body([result(1, { minutesAgo: 50 })])));
        assertEquals(await mark(u.id), lessonId(2));
        const res = await ok(await sync(u.token, body([result(9, { minutesAgo: 40 })])));
        assertEquals(await mark(u.id), lessonId(2));
        assertEquals(res.state.courses[0]?.completedLessonIds, [lessonId(1), lessonId(9)]);
        // Lessons 2 to 8 on the road: the road then goes on past the done lesson 9.
        const road = [2, 3, 4, 5, 6, 7, 8].map((n, i) =>
          result(n, { minutesAgo: 35 - i * 4, seconds: 60 }),
        );
        await ok(await sync(u.token, body(road)));
        assertEquals(await mark(u.id), lessonId(10));
      },
    );

    await t.step(
      'D96 (D41 case): after lessons are added in the middle, every lesson up to the mark stays open',
      async () => {
        const u = await newUser();
        await ok(
          await sync(u.token, body([result(1, { minutesAgo: 50 }), result(2, { minutesAgo: 40 })])),
        );
        // As if lessons 3 and 4 were inserted before the user's old next lesson (now 5).
        await sql`update public.course_enrollment set current_lesson_id = ${lessonId(5)}
                   where user_id = ${u.id}`;
        const res = await ok(
          await sync(u.token, body([result(5, { minutesAgo: 30 }), result(6, { minutesAgo: 20 })])),
        );
        assertEquals(
          res.verdicts.map((v) => [v.status, v.flags]),
          [
            ['accepted', []], // open: at the mark
            ['rejected', ['locked']], // 3 and 4 are not done yet
          ],
        );
        // The mark never moves back; the inserted lesson 3 is next.
        assertEquals(await mark(u.id), lessonId(5));
        const after = await ok(
          await sync(u.token, body([result(3, { minutesAgo: 15 }), result(4, { minutesAgo: 5 })])),
        );
        assertEquals(
          after.verdicts.map((v) => v.status),
          ['accepted', 'accepted'],
        );
        assertEquals(await mark(u.id), lessonId(6));
      },
    );

    await t.step(
      "D96: Practice counts a person lesson's mistakes in a course the user hasn't added",
      async () => {
        const u = await newUser();
        await ok(await sync(u.token, body([result(9, { wrong: [exerciseId(9, 1)] })])));
        const later = new Date(Date.parse(NOW) + 24 * 3_600_000).toISOString();
        const next = await ok(await handleSync(request(u.token, body([])), deps(later)));
        assertEquals(next.state.courses, []);
        assertEquals(next.state.reviewDueToday, 1);
        // Practised like any other item: right, so it moves up and is no longer due today.
        const done = await ok(
          await handleSync(
            request(
              u.token,
              body([practice([{ exerciseId: exerciseId(9, 1), correct: true }], { now: later })]),
            ),
            deps(later),
          ),
        );
        // It counts like any Practice session: accepted, with its minute.
        assertEquals(
          done.verdicts.map((v) => [v.status, v.minutes]),
          [['accepted', 1]],
        );
        assertEquals(done.state.reviewDueToday, 0);
        assertEquals(done.state.courses, []);
      },
    );

    await t.step('D96: the course entries keep the shape older apps read', async () => {
      const u = await newUser();
      const res = await ok(await sync(u.token, body([result(1)])));
      assertEquals(Object.keys(res.state.courses[0] ?? {}).sort(), [
        'active',
        'addedAt',
        'completedLessonIds',
        'courseId',
        'currentLessonId',
      ]);
    });
  } finally {
    await sql`delete from public.people_lessons where person_id = ${PERSON}`;
    await cleanUp();
  }
});
