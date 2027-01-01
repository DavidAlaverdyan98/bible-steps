// GENERATED – do not edit. Copied from src/domain/startPage.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* D106: the start page. Signing in or "Continue as a guest" goes straight to Home, with no course
   or goal questions: the daily goal keeps its default (10 minutes, R1) and the first course is the
   catalog's first, Simple Bible. Both can be changed later (Settings, Courses). */

/**
 * The course to add when the start page is done: the catalog's first course, only if this phone
 * (or the account just restored on it) never added one. An existing account's own courses win.
 */
export function startCourseToAdd(
  catalog: readonly string[],
  enrolled: readonly { courseId: string }[],
): string | null {
  if (enrolled.length > 0) return null;
  return catalog[0] ?? null;
}
