// GENERATED – do not edit. Copied from src/domain/heroAccess.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { PEOPLE_COURSE_ID } from './config.ts';

/** D108: position is relative to one hero. No other course requires this purchase. */
export function needsHeroesSubscription(lesson: { course: string; position: number }): boolean {
  return lesson.course === PEOPLE_COURSE_ID && lesson.position !== 1;
}

/** D108: the same rule from a lesson ID (`pp-<hero>-<position>`), for review items and routes. */
export function heroesLessonIsPaid(courseId: string, lessonId: string): boolean {
  const position = /^pp-\d+-(\d+)$/.exec(lessonId)?.[1];
  return (
    position !== undefined &&
    needsHeroesSubscription({ course: courseId, position: Number(position) })
  );
}

/** D108: Practice answers the server applies: paid exercises only while paid (the rest stay
    queued as they were). Exercise IDs are `<lesson>-e<n>`; only `pp-` lessons can be paid. */
export function heroesPracticeAnswers<T extends { exerciseId: string }>(
  answers: readonly T[],
  paid: boolean,
): T[] {
  if (paid) return [...answers];
  return answers.filter(
    (a) => !heroesLessonIsPaid(PEOPLE_COURSE_ID, a.exerciseId.replace(/-e\d+$/, '')),
  );
}

/** D108: a verified paid period (server): from `start` until before `end` (ISO times). */
export type HeroesPeriod = { start: string; end: string };

/** D108: whether one of these paid periods covers this moment. */
export function heroesPaidAt(periods: readonly HeroesPeriod[], at: string): boolean {
  const t = Date.parse(at);
  return periods.some((p) => Date.parse(p.start) <= t && t < Date.parse(p.end));
}

/** D108: how long paid lessons stay open without a new server check. */
export const HEROES_OFFLINE_DAYS = 7;
/** D108 (David, Jan 2, 2027): a store check this recent is enough for access and downloads. */
export const HEROES_FRESH_CHECK_MINUTES = 60;
/** D108 (David, Jan 2, 2027): unclaimed purchase records are kept this long after access ended. */
export const HEROES_RETENTION_MONTHS = 12;
/** Phone and server clocks may differ this much before a clock counts as turned back. */
export const HEROES_CLOCK_SLACK_MINUTES = 5;
/** Per clock hour: store proofs one IP address may present, and checks of one proof (a guest
    opening many heroes downloads one pack each). */
export const HEROES_RATE_LIMITS = { ip: 120, proof: 60 } as const;

const MINUTE = 60_000;

/**
 * D108: offline permission. The earlier of seven days after the server's check and the end of
 * paid (or store-confirmed grace) time. Null when there is no access now.
 */
export function heroesOfflineUntil(accessUntil: string | null, verifiedAt: string): string | null {
  if (accessUntil === null || Date.parse(accessUntil) <= Date.parse(verifiedAt)) return null;
  const week = Date.parse(verifiedAt) + HEROES_OFFLINE_DAYS * 24 * 60 * MINUTE;
  return new Date(Math.min(week, Date.parse(accessUntil))).toISOString();
}

export type HeroesPermission = { verifiedAt: string; offlineUntil: string | null };

/**
 * D108: whether paid lessons open on the phone now. A phone clock earlier than the server's check
 * (turned back) locks them until the next check; so does the end of the offline permission.
 */
export function heroesOpen(p: HeroesPermission | null, now: string): boolean {
  if (!p || p.offlineUntil === null) return false;
  const t = Date.parse(now);
  if (t < Date.parse(p.verifiedAt) - HEROES_CLOCK_SLACK_MINUTES * MINUTE) return false;
  return t < Date.parse(p.offlineUntil);
}

/** D108: a saved store check is fresh enough for access and downloads (not for a purchase). */
export function heroesCheckIsFresh(checkedAt: string, now: string): boolean {
  const age = Date.parse(now) - Date.parse(checkedAt);
  return age >= 0 && age < HEROES_FRESH_CHECK_MINUTES * MINUTE;
}

/** D108: records of no account whose access ended before this are deleted. */
export function heroesRetentionCutoff(now: string): string {
  const d = new Date(now);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - HEROES_RETENTION_MONTHS);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString();
}

/** The clock hour a rate-limit hit counts in. */
export function heroesRateWindow(now: string): string {
  const d = new Date(now);
  d.setUTCMinutes(0, 0, 0);
  return d.toISOString();
}
