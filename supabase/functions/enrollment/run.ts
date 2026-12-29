import type { TransactionSql } from "../_shared/deps.ts";
import { z } from "../_shared/deps.ts";
import { nextMark } from "../_shared/domain/unlock.ts";
import type { Outcome } from "../_shared/endpoint.ts";
import * as store from "../_shared/store.ts";
import type { SyncResponse } from "../sync/schema.ts";

/* POST /functions/v1/enrollment: add a course or remove it from the user's courses (R2, R5, R6).
   Removing keeps the row and every result, so adding it again brings the progress back. */

export const EnrollmentSchema = z.strictObject({
  courseId: z.string().min(1).max(64),
  action: z.enum(["add", "remove"]),
});

export type EnrollmentRequest = z.infer<typeof EnrollmentSchema>;
export type EnrollmentResponse = { courses: SyncResponse["state"]["courses"] };

export async function runEnrollment(
  tx: TransactionSql,
  userId: string,
  input: EnrollmentRequest,
  now: string,
): Promise<Outcome<EnrollmentResponse>> {
  // The same lock as sync, so an add and a sync can't interleave on the enrollment row.
  await store.lockUser(tx, userId);
  const profile = await store.readProfile(tx, userId);
  if (!profile) {
    return {
      ok: false,
      status: 404,
      code: "no_profile",
      message: "No profile.",
    };
  }
  // R27: nothing is saved before the consent.
  if (!profile.consented) {
    return {
      ok: false,
      status: 403,
      code: "consent_required",
      message: "Accept the terms first.",
    };
  }
  const completed = await store.readCompleted(tx, userId);
  if (input.action === "add") {
    const ordered = (await store.readCatalog(tx))
      .filter((l) => l.courseId === input.courseId)
      .sort((a, b) => a.level - b.level || a.position - b.position)
      .map((l) => l.lessonId);
    if (ordered.length === 0) {
      return {
        ok: false,
        status: 404,
        code: "unknown_course",
        message: "No such course.",
      };
    }
    // D16, D96: a new course starts at its first lesson not done; a course added again keeps
    // its stored mark (addEnrollment leaves it).
    const done = completed.filter((c) => c.courseId === input.courseId).map((
      c,
    ) => c.lessonId);
    const current = nextMark(ordered, done) ?? ordered[0] ?? "";
    await store.addEnrollment(tx, userId, input.courseId, current, now);
  } else {
    await store.removeEnrollment(tx, userId, input.courseId);
  }
  const enrollments = await store.readEnrollments(tx, userId);
  return {
    ok: true,
    body: {
      courses: enrollments.map((e) => ({
        ...e,
        completedLessonIds: [
          ...new Set(
            completed.filter((c) => c.courseId === e.courseId).map((c) =>
              c.lessonId
            ),
          ),
        ].sort(),
      })),
    },
  };
}
