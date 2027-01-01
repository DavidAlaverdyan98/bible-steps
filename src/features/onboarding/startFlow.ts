import { router } from 'expo-router';

import { getCourses } from '@/content/loader';
import { startCourseToAdd } from '@/domain/startPage.ts';
import { now } from '@/lib/clock';
import { useAccount } from '@/state/account';
import { useSettings } from '@/state/settings';

import type { AccountDeps } from '../account/accountFlow';
import { accountDeps } from '../account/appAccount';
import { changeCourse, type CourseStores } from '../courses/courseFlow';

/* D106: leaving the start page, signed in or as a guest. No course, goal or lesson questions:
   Home opens with Simple Bible at level 1; the goal keeps its default (Settings changes it). */

/**
 * Marks onboarding done and adds the first catalog course if none was ever added (an account
 * restored at sign-in keeps its own). Signed in, the course is sent to the server (R5).
 */
export function finishStart(stores: CourseStores, deps: AccountDeps | null, at: string): void {
  const courses = getCourses();
  const catalog = courses.ok ? courses.value.map((c) => c.id) : [];
  const add = startCourseToAdd(catalog, stores.settings.getState().activeCourses);
  if (add !== null) void changeCourse(stores, deps, add, 'add', at);
  stores.settings.getState().completeOnboarding();
}

/** Once, the first time the start page is left: the app's stores and server. */
export function finishStartNow(): void {
  if (useSettings.getState().onboardingDone) return;
  finishStart({ account: useAccount, settings: useSettings }, accountDeps(), now().toISOString());
}

/**
 * Home, with nothing behind it: Android's Back then leaves the app instead of returning to the
 * language or start page.
 */
export function goHomeFresh(): void {
  if (router.canDismiss()) router.dismissAll();
  router.replace('/');
}
