// GENERATED – do not edit. Copied from src/domain/enrollment.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* The courses a user takes (R2, R3, R5, R6). A removed course stays in the list as inactive, so
   its progress is kept; adding it again makes it active and the most recently added (D14). */

import { PEOPLE_COURSE_ID } from './config.ts';

export type Enrollment = {
  readonly courseId: string;
  /** ISO instant of the last time it was added. */
  readonly addedAt: string;
  readonly active: boolean;
};

/** A course in the server's state; `addedAt` is missing in snapshots saved before Step 3. */
export type ServerCourse = {
  readonly courseId: string;
  readonly active: boolean;
  readonly addedAt?: string;
};

/** Adds a course, or makes a removed one active again. No limit (R6). */
export function enroll(list: readonly Enrollment[], courseId: string, at: string): Enrollment[] {
  const found = list.find((c) => c.courseId === courseId);
  if (found?.active) return [...list];
  if (found)
    return list.map((c) => (c.courseId === courseId ? { ...c, addedAt: at, active: true } : c));
  return [...list, { courseId, addedAt: at, active: true }];
}

/** Removes a course from "my courses"; its progress is kept (R5). */
export function unenroll(list: readonly Enrollment[], courseId: string): Enrollment[] {
  return list.map((c) => (c.courseId === courseId ? { ...c, active: false } : c));
}

/**
 * The server's courses win (R29), except those with a change not sent yet (`pending`). Courses
 * only on this phone stay; new ones from the server are added at the end. People of the Bible is
 * never one of "my courses" (D98): the server keeps a row for its progress, the phone skips it.
 */
export function mergeServerCourses(
  local: readonly Enrollment[],
  server: readonly ServerCourse[],
  pending: readonly string[],
): Enrollment[] {
  const fromServer = new Map(server.map((c) => [c.courseId, c]));
  const take = (c: ServerCourse | undefined): c is ServerCourse =>
    c !== undefined && !pending.includes(c.courseId);
  const merged = local.map((c) => {
    const s = fromServer.get(c.courseId);
    return take(s) ? { ...c, active: s.active, addedAt: s.addedAt ?? c.addedAt } : c;
  });
  const known = new Set(local.map((c) => c.courseId));
  for (const s of server) {
    if (known.has(s.courseId) || !take(s) || s.courseId === PEOPLE_COURSE_ID) continue;
    merged.push({ courseId: s.courseId, active: s.active, addedAt: s.addedAt ?? EPOCH });
  }
  return merged;
}

/** For a server course without a date: older than any real one. */
const EPOCH = '1970-01-01T00:00:00.000Z';
