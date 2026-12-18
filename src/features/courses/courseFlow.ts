import type { CourseAction } from '@/api/backend';

import type { AccountDeps } from '../account/accountFlow';

/* Adding and removing courses (R2, R5, R6). The phone changes at once (a preview); signed in,
   the change is queued and sent to the enrollment function, whose answer then wins (R29). Removing
   keeps the course's progress, on the phone and on the server. */

export type CourseStores = Pick<AccountDeps['stores'], 'account' | 'settings'>;

/** Course IDs whose change is still waiting to be sent. */
const pendingIds = (stores: CourseStores) =>
  stores.account.getState().coursesToSend.map((c) => c.courseId);

/**
 * Adds or removes a course on this phone, and (signed in) sends it. `deps` is null when this
 * build has no accounts (D44).
 */
export function changeCourse(
  stores: CourseStores,
  deps: AccountDeps | null,
  courseId: string,
  action: CourseAction,
  at: string,
): Promise<void> {
  const { settings, account } = stores;
  if (action === 'add') settings.getState().addCourse(courseId, at);
  else settings.getState().removeCourse(courseId);
  if (!deps || account.getState().userId === null) return Promise.resolve();
  account.getState().queueCourse({ courseId, action });
  return pushCourses(deps);
}

const pushing = new WeakMap<AccountDeps, Promise<void>>();

/** Sends the waiting course changes, one request at a time. */
export function pushCourses(deps: AccountDeps): Promise<void> {
  const running = pushing.get(deps);
  const next = (running ?? Promise.resolve()).then(() => sendCourses(deps));
  pushing.set(deps, next);
  return next;
}

async function sendCourses(deps: AccountDeps): Promise<void> {
  const { account, settings } = deps.stores;
  const userId = account.getState().userId;
  if (userId === null || !account.getState().checked || account.getState().consent !== 'none')
    return;
  for (const change of [...account.getState().coursesToSend]) {
    if (account.getState().userId !== userId) return;
    let reply = await deps.backend.enroll(change.courseId, change.action);
    if (!reply.ok && reply.error.kind === 'unauthorized') {
      const fresh = await deps.backend.refreshSession();
      if (account.getState().userId !== userId) return;
      if (!fresh.ok) return;
      reply = await deps.backend.enroll(change.courseId, change.action);
    }
    // D59: signed out (or another account) mid-flight — never apply the old account's courses.
    if (account.getState().userId !== userId) return;
    if (!reply.ok) {
      // A course the server's catalog doesn't have can never be saved: stop sending it.
      if (reply.error.kind === 'server' && reply.error.code === 'unknown_course') {
        account.getState().courseSent(change);
        continue;
      }
      return; // Offline or a server error: the next start or change tries again.
    }
    account.getState().courseSent(change);
    settings.getState().applyServerCourses(reply.value, pendingIds(deps.stores));
  }
}

/**
 * R5, D18: after sign-up or sign-in, the courses added on this phone that the account doesn't
 * have yet are sent (the first lesson's course already arrived with its result).
 */
export function sendLocalCourses(
  deps: AccountDeps,
  server: readonly { courseId: string; active: boolean }[],
): Promise<void> {
  const { account, settings } = deps.stores;
  for (const c of settings.getState().activeCourses) {
    const known = server.find((s) => s.courseId === c.courseId);
    if (c.active && !known?.active)
      account.getState().queueCourse({ courseId: c.courseId, action: 'add' });
  }
  return pushCourses(deps);
}

/**
 * R5, R29: each new official snapshot brings the account's courses (added or removed on another
 * phone). Returns the unsubscribe function.
 */
export function followServerCourses(deps: AccountDeps): () => void {
  const { account, settings, server } = deps.stores;
  return server.subscribe((now, before) => {
    if (now.snapshot === before.snapshot || now.snapshot === null) return;
    if (account.getState().consent !== 'none') return;
    settings.getState().applyServerCourses(now.snapshot.courses, pendingIds(deps.stores));
  });
}
