import { assertEquals } from "jsr:@std/assert@1.0.19";

import { handleAuthenticated } from "../_shared/endpoint.ts";
import {
  body,
  cleanUp,
  COURSE,
  deps,
  lessonId,
  newUser,
  NOW,
  ok,
  request,
  result,
  seedCatalog,
  sql,
} from "../_shared/test_support.ts";
import { handleSync } from "../sync/handler.ts";
import {
  type EnrollmentResponse,
  EnrollmentSchema,
  runEnrollment,
} from "./run.ts";

/* enrollment against the local database with an injected clock (D55). */

const opts = { sanitizeOps: false, sanitizeResources: false };
const OTHER = "fn-test-other";
const LATER = "2027-01-21T12:00:00.000Z";

const enroll = (token: string | null, payload: unknown, now: string = NOW) =>
  handleAuthenticated(
    request(token, payload),
    deps(now),
    EnrollmentSchema,
    runEnrollment,
  );

async function courses(res: Response): Promise<EnrollmentResponse["courses"]> {
  if (res.status !== 200) {
    throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  }
  return ((await res.json()) as EnrollmentResponse).courses;
}

Deno.test({ name: "enrollment", ...opts }, async (t) => {
  await seedCatalog();
  await sql`
    insert into public.lessons_catalog
      (lesson_id, course_id, level, position, est_minutes, exercise_count, version, status)
    values ('fo-1-01', ${OTHER}, 1, 1, 4, 6, 1, 'approved')
    on conflict (lesson_id) do nothing`;
  try {
    await t.step(
      "R2, R3, R6, D16: any course can be added; it starts at its first lesson",
      async () => {
        const u = await newUser();
        await courses(
          await enroll(u.token, { courseId: COURSE, action: "add" }),
        );
        const list = await courses(
          await enroll(u.token, { courseId: OTHER, action: "add" }),
        );
        assertEquals(list, [
          {
            courseId: COURSE,
            active: true,
            addedAt: NOW,
            currentLessonId: lessonId(1),
            completedLessonIds: [],
          },
          {
            courseId: OTHER,
            active: true,
            addedAt: NOW,
            currentLessonId: "fo-1-01",
            completedLessonIds: [],
          },
        ]);
      },
    );

    await t.step(
      "R5: removing and adding again keeps the progress; sync agrees",
      async () => {
        const u = await newUser();
        await ok(
          await handleSync(
            request(u.token, body([result(1), result(2)])),
            deps(),
          ),
        );
        let list = await courses(
          await enroll(u.token, { courseId: COURSE, action: "remove" }),
        );
        assertEquals(
          list.map((c) => [c.active, c.currentLessonId, c.completedLessonIds]),
          [
            [false, lessonId(3), [lessonId(1), lessonId(2)]],
          ],
        );
        list = await courses(
          await enroll(u.token, { courseId: COURSE, action: "add" }, LATER),
        );
        assertEquals(list, [
          {
            courseId: COURSE,
            active: true,
            addedAt: LATER, // added again: the most recently added (D14)
            currentLessonId: lessonId(3),
            completedLessonIds: [lessonId(1), lessonId(2)],
          },
        ]);
        const state =
          (await ok(await handleSync(request(u.token, body([])), deps(LATER))))
            .state;
        assertEquals(state.courses, list);
      },
    );

    await t.step(
      "D14: adding a course that is already active keeps its date",
      async () => {
        const u = await newUser();
        await courses(
          await enroll(u.token, { courseId: COURSE, action: "add" }),
        );
        const list = await courses(
          await enroll(u.token, { courseId: COURSE, action: "add" }, LATER),
        );
        assertEquals(list.map((c) => c.addedAt), [NOW]);
      },
    );

    await t.step(
      "R5: a course retired from lessons_catalog can still be removed",
      async () => {
        const retired = "fn-test-retired";
        await sql`
          insert into public.lessons_catalog
            (lesson_id, course_id, level, position, est_minutes, exercise_count, version, status)
          values ('fr-1-01', ${retired}, 1, 1, 4, 6, 1, 'approved')
          on conflict (lesson_id) do nothing`;
        try {
          const u = await newUser();
          await courses(
            await enroll(u.token, { courseId: retired, action: "add" }),
          );
          await sql`delete from public.lessons_catalog where course_id = ${retired}`;
          const list = await courses(
            await enroll(u.token, { courseId: retired, action: "remove" }),
          );
          assertEquals(
            list.map((c) => [c.courseId, c.active]),
            [[retired, false]],
          );
        } finally {
          await sql`delete from public.lessons_catalog where course_id = ${retired}`;
        }
      },
    );

    await t.step(
      "errors: unknown course, no consent, extra field, no token",
      async () => {
        const u = await newUser();
        const unknown = await enroll(u.token, {
          courseId: "nope",
          action: "add",
        });
        assertEquals([unknown.status, (await unknown.json()).error.code], [
          404,
          "unknown_course",
        ]);
        const fresh = await newUser({ consent: false });
        const noConsent = await enroll(fresh.token, {
          courseId: COURSE,
          action: "add",
        });
        assertEquals([noConsent.status, (await noConsent.json()).error.code], [
          403,
          "consent_required",
        ]);
        const extra = await enroll(u.token, {
          courseId: COURSE,
          action: "add",
          userId: fresh.id,
        });
        assertEquals(extra.status, 400);
        await extra.body?.cancel();
        const anon = await enroll(null, { courseId: COURSE, action: "add" });
        assertEquals(anon.status, 401);
        await anon.body?.cancel();
        const rows =
          await sql`select 1 from public.course_enrollment where user_id = ${fresh.id}`;
        assertEquals(rows.length, 0);
      },
    );

    await t.step(
      "D96: a course added after a person's lessons starts at its first lesson not done",
      async () => {
        await sql`insert into public.people_lessons (person_id, position, lesson_id)
                  values ('fn-enroll-person', 1, ${lessonId(9)})`;
        try {
          const u = await newUser();
          // A lesson from a person's page as the very first lesson: no course row is made.
          await ok(
            await handleSync(request(u.token, body([result(9)])), deps()),
          );
          const list = await courses(
            await enroll(u.token, { courseId: COURSE, action: "add" }),
          );
          assertEquals(
            list.map((c) => [c.currentLessonId, c.completedLessonIds]),
            [[lessonId(1), [lessonId(9)]]],
          );
        } finally {
          await sql`delete from public.people_lessons
                    where person_id = 'fn-enroll-person'`;
        }
      },
    );
  } finally {
    await sql`delete from public.lessons_catalog where course_id = ${OTHER}`;
    await cleanUp();
  }
});
