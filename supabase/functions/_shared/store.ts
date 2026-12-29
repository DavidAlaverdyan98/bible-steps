import { TERMS_VERSION } from './domain/config.ts';
import { consentNeeded } from './domain/consent.ts';
import type { TransactionSql } from './deps.ts';
import type { ReviewItem, ReviewLevel } from './domain/review.ts';
import type { PersonPath } from './domain/people.ts';
import type { CatalogLesson } from './domain/serverChecks.ts';
import { localDate } from './domain/time.ts';

/* Every SQL statement of the Edge Functions, in one place for review. The connection bypasses RLS (D55), so
   each statement that touches user data has `user_id = ${userId}`, the ID from the verified
   token. The only exception is the lesson catalog, which belongs to no user. */

type Tx = TransactionSql;

/** Serialises syncs of one user: two phones at once can't count anything twice. */
export async function lockUser(tx: Tx, userId: string): Promise<void> {
  await tx`select pg_advisory_xact_lock(hashtextextended(${userId}::text, 0))`;
}

export type Profile = {
  timeZone: string | null;
  timeZoneChangedAt: string | null;
  goal: number;
  /** R27: learning data is stored only after this consent. */
  consented: boolean;
};

export async function readProfile(tx: Tx, userId: string): Promise<Profile | null> {
  const rows = await tx<
    { time_zone: string | null; changed: Date | null; goal: number; consent: Date | null; terms: Date | null; age: Date | null; terms_version: string | null }[]
  >`select time_zone, time_zone_changed_at as changed, daily_goal_minutes as goal,
       consent_learning_data_at as consent, terms_version, terms_accepted_at as terms, age_confirmed_at as age
      from public.profiles where user_id = ${userId}`;
  const row = rows[0];
  if (!row) return null;
  return {
    timeZone: row.time_zone,
    timeZoneChangedAt: row.changed ? row.changed.toISOString() : null,
    goal: row.goal,
    consented: consentNeeded({
      consentLearningDataAt: iso(row.consent),
      termsVersion: row.terms_version,
      termsAcceptedAt: iso(row.terms),
      ageConfirmedAt: iso(row.age),
    }, TERMS_VERSION) === 'none',
  };
}

export async function saveTimeZone(
  tx: Tx,
  userId: string,
  change: { from: string | null; to: string; at: string },
): Promise<void> {
  await tx`
    update public.profiles set time_zone = ${change.to}, time_zone_changed_at = ${change.at}
     where user_id = ${userId}`;
  await tx`
    insert into public.time_zone_changes (user_id, changed_at, from_tz, to_tz)
    values (${userId}, ${change.at}, ${change.from}, ${change.to})`;
}

/** A catalog lesson with its exercise IDs (D17; empty when published before Task 3.4). */
export type CatalogEntry = CatalogLesson & { exerciseIds: string[] };

/** Not user data: every signed-in user reads the same catalog. */
export async function readCatalog(tx: Tx): Promise<CatalogEntry[]> {
  const rows = await tx<
    {
      lesson_id: string;
      course_id: string;
      level: number;
      position: number;
      est_minutes: number;
      exercise_count: number;
      exercise_ids: string[];
    }[]
  >`select lesson_id, course_id, level, position, est_minutes, exercise_count, exercise_ids
      from public.lessons_catalog`;
  return rows.map((r) => ({
    lessonId: r.lesson_id,
    courseId: r.course_id,
    level: r.level,
    position: r.position,
    estMinutes: r.est_minutes,
    exerciseCount: r.exercise_count,
    exerciseIds: r.exercise_ids,
  }));
}

/** Lessons completed (accepted or progress_only), with their course (D16). */
/** D96: People of the Bible, each person's lessons in story order. Not user data. */
export async function readPeople(tx: Tx): Promise<PersonPath[]> {
  const rows = await tx<{ person_id: string; lesson_id: string }[]>`
    select person_id, lesson_id from public.people_lessons order by person_id, position`;
  const byPerson = new Map<string, string[]>();
  for (const r of rows) {
    byPerson.set(r.person_id, [...(byPerson.get(r.person_id) ?? []), r.lesson_id]);
  }
  return [...byPerson].map(([personId, lessonIds]) => ({ personId, lessonIds }));
}

export async function readCompleted(
  tx: Tx,
  userId: string,
): Promise<{ courseId: string; lessonId: string }[]> {
  const rows = await tx<{ course_id: string; lesson_id: string }[]>`
    select distinct course_id, lesson_id from public.lesson_results
     where user_id = ${userId} and kind = 'lesson' and lesson_id is not null
       and status in ('accepted', 'progress_only')`;
  return rows.map((r) => ({ courseId: r.course_id, lessonId: r.lesson_id }));
}

export type StoredResult = {
  clientResultId: string;
  status: 'accepted' | 'progress_only' | 'rejected';
  flags: string[];
  localDate: string;
  minutes: number;
  finishedAt: string;
  receivedAt: string;
};

export async function readStored(
  tx: Tx,
  userId: string,
  clientResultIds: string[],
): Promise<StoredResult[]> {
  if (clientResultIds.length === 0) return [];
  const rows = await tx<
    {
      client_result_id: string;
      status: StoredResult['status'];
      flags: string[];
      local_date: string;
      minutes: number;
      finished_at: Date;
      received_at: Date;
    }[]
  >`select client_result_id, status, flags, local_date::text, minutes, finished_at, received_at
      from public.lesson_results
     where user_id = ${userId} and client_result_id = any(${clientResultIds}::uuid[])`;
  return rows.map((r) => ({
    clientResultId: r.client_result_id,
    status: r.status,
    flags: r.flags,
    localDate: r.local_date,
    minutes: r.minutes,
    finishedAt: r.finished_at.toISOString(),
    receivedAt: r.received_at.toISOString(),
  }));
}

/** Accepted results finished at or after `since`, for the hourly limits (D10, D51). */
export async function readRecentAccepted(
  tx: Tx,
  userId: string,
  since: string,
): Promise<{ kind: 'lesson' | 'practice'; finishedAt: string }[]> {
  const rows = await tx<{ kind: 'lesson' | 'practice'; finished_at: Date }[]>`
    select kind, finished_at from public.lesson_results
     where user_id = ${userId} and status = 'accepted' and finished_at >= ${since}`;
  return rows.map((r) => ({ kind: r.kind, finishedAt: r.finished_at.toISOString() }));
}

export type NewResultRow = {
  clientResultId: string;
  kind: 'lesson' | 'practice';
  lessonId: string | null;
  courseId: string;
  startedAt: string;
  finishedAt: string;
  receivedAt: string;
  localDate: string;
  minutes: number;
  exerciseCount: number;
  mistakes: number;
  isRepeat: boolean;
  status: 'accepted' | 'progress_only' | 'rejected';
  flags: string[];
};

export async function insertResult(tx: Tx, userId: string, r: NewResultRow): Promise<void> {
  await tx`
    insert into public.lesson_results (user_id, client_result_id, kind, lesson_id, course_id,
      started_at, finished_at, received_at, local_date, minutes, exercise_count, mistakes,
      is_repeat, status, flags)
    values (${userId}, ${r.clientResultId}, ${r.kind}, ${r.lessonId}, ${r.courseId},
      ${r.startedAt}, ${r.finishedAt}, ${r.receivedAt}, ${r.localDate}, ${r.minutes},
      ${r.exerciseCount}, ${r.mistakes}, ${r.isRepeat}, ${r.status}, ${r.flags}::text[])
    on conflict (user_id, client_result_id) do nothing`;
}

/**
 * D96: moves an existing enrollment's mark. Never creates a course: a lesson finished from a
 * person's page must not add its course to the user's courses (R5, R7).
 */
export async function saveMark(
  tx: Tx,
  userId: string,
  courseId: string,
  currentLessonId: string,
): Promise<void> {
  await tx`
    update public.course_enrollment set current_lesson_id = ${currentLessonId}
     where user_id = ${userId} and course_id = ${courseId}`;
}

export async function saveEnrollment(
  tx: Tx,
  userId: string,
  courseId: string,
  currentLessonId: string,
  now: string,
): Promise<void> {
  await tx`
    insert into public.course_enrollment (user_id, course_id, current_lesson_id, added_at)
    values (${userId}, ${courseId}, ${currentLessonId}, ${now})
    on conflict (user_id, course_id) do update set current_lesson_id = excluded.current_lesson_id
     where course_enrollment.user_id = ${userId}`;
}

/**
 * R5: adds a course, or makes a removed one active again with a new added_at (D14: "most recently
 * added"). Its current lesson is kept when the row exists.
 */
export async function addEnrollment(
  tx: Tx,
  userId: string,
  courseId: string,
  currentLessonId: string,
  now: string,
): Promise<void> {
  await tx`
    insert into public.course_enrollment (user_id, course_id, current_lesson_id, added_at, active)
    values (${userId}, ${courseId}, ${currentLessonId}, ${now}, true)
    on conflict (user_id, course_id) do update
      set active = true,
          added_at = case when course_enrollment.active then course_enrollment.added_at
                          else excluded.added_at end
     where course_enrollment.user_id = ${userId}`;
}

/** R5: removes a course from the user's courses; the row and every result stay. */
export async function removeEnrollment(tx: Tx, userId: string, courseId: string): Promise<void> {
  await tx`
    update public.course_enrollment set active = false
     where user_id = ${userId} and course_id = ${courseId}`;
}

export async function readEnrollments(
  tx: Tx,
  userId: string,
): Promise<{ courseId: string; active: boolean; addedAt: string; currentLessonId: string }[]> {
  const rows = await tx<
    { course_id: string; active: boolean; added_at: Date; current_lesson_id: string }[]
  >`
    select course_id, active, added_at, current_lesson_id from public.course_enrollment
     where user_id = ${userId} order by added_at, course_id`;
  return rows.map((r) => ({
    courseId: r.course_id,
    active: r.active,
    addedAt: r.added_at.toISOString(),
    currentLessonId: r.current_lesson_id,
  }));
}

export type DayRow = {
  date: string;
  minutes: number;
  /** Accepted lessons and Practice sessions that day: 1 or more makes a streak day (D71). */
  sessions: number;
  goalMinutes: number;
  goalMet: boolean;
  protected: boolean;
};

/** Every day of this user, oldest first: the streak replays them all (D4). */
export async function readDays(tx: Tx, userId: string): Promise<DayRow[]> {
  const rows = await tx<
    {
      d: string;
      minutes: number;
      sessions: number;
      goal_minutes: number;
      goal_met: boolean;
      protected: boolean;
    }[]
  >`select local_date::text as d, minutes, sessions, goal_minutes, goal_met, protected
      from public.daily_activity where user_id = ${userId} order by local_date`;
  return rows.map((r) => ({
    date: r.d,
    minutes: r.minutes,
    sessions: r.sessions,
    goalMinutes: r.goal_minutes,
    goalMet: r.goal_met,
    protected: r.protected,
  }));
}

/** Accepted results of this user on the given dates, one row each (D49: each result's stored date). */
export async function readAcceptedMinutes(
  tx: Tx,
  userId: string,
  dates: string[],
): Promise<{ localDate: string; minutes: number }[]> {
  if (dates.length === 0) return [];
  const rows = await tx<{ d: string; minutes: number }[]>`
    select local_date::text as d, minutes from public.lesson_results
     where user_id = ${userId} and status = 'accepted' and local_date = any(${dates}::date[])`;
  return rows.map((r) => ({ localDate: r.d, minutes: r.minutes }));
}

/**
 * D71, for the deploy: a `sync` from before D71 that ran after the migration wrote day rows with
 * `sessions = 0` despite accepted results. Recount this user's days still at 0 from their accepted
 * results (D49: stored dates). Remove with the cleanup migration that drops `streaks.grace_days`.
 */
export async function healSessions(tx: Tx, userId: string): Promise<void> {
  await tx`
    update public.daily_activity a
       set sessions = c.n
      from (
        select local_date, count(*)::smallint as n
          from public.lesson_results
         where user_id = ${userId} and status = 'accepted'
         group by local_date
      ) c
     where a.user_id = ${userId} and a.local_date = c.local_date and a.sessions = 0`;
}

export async function saveDay(tx: Tx, userId: string, day: DayRow): Promise<void> {
  await tx`
    insert into public.daily_activity
      (user_id, local_date, minutes, sessions, goal_minutes, goal_met, protected)
    values (${userId}, ${day.date}, ${day.minutes}, ${day.sessions}, ${day.goalMinutes},
      ${day.goalMet}, ${day.protected})
    on conflict (user_id, local_date) do update set minutes = excluded.minutes,
      sessions = excluded.sessions, goal_minutes = excluded.goal_minutes, goal_met = excluded.goal_met,
      protected = excluded.protected
     where daily_activity.user_id = ${userId}`;
}

export async function saveStreak(
  tx: Tx,
  userId: string,
  s: { current: number; longest: number; lastStreakDate: string | null },
  computedAt: string,
): Promise<void> {
  // D71: no grace days. grace_days stays 0 and last_goal_date holds the last streak day until a
  // later migration drops and renames them (docs/architecture.md).
  await tx`
    insert into public.streaks (user_id, current, longest, grace_days, last_goal_date, computed_at)
    values (${userId}, ${s.current}, ${s.longest}, 0, ${s.lastStreakDate}, ${computedAt})
    on conflict (user_id) do update set current = excluded.current, longest = excluded.longest,
      grace_days = 0, last_goal_date = excluded.last_goal_date,
      computed_at = excluded.computed_at
     where streaks.user_id = ${userId}`;
}

export type Account = {
  dailyGoal: number;
  uiLanguage: string | null;
  timeZone: string | null;
  username: string | null;
  avatarId: string | null;
  challengePushMuted: boolean;
  /** D92: "Show my badge to others" (off by default). */
  showSupporterBadge: boolean;
  /** D80: David renamed the username; the app asks for a new one until one is saved. */
  usernameReset: boolean;
  consentLearningDataAt: string | null;
  termsVersion: string | null;
  termsAcceptedAt: string | null;
  ageConfirmedAt: string | null;
};

const iso = (d: Date | null) => (d === null ? null : d.toISOString());

export async function readAccount(tx: Tx, userId: string): Promise<Account | null> {
  const rows = await tx<
    {
      goal: number;
      lang: string | null;
      zone: string | null;
      username: string | null;
      avatar_id: string | null;
      challenge_push_muted: boolean;
      show_supporter_badge: boolean;
      username_reset: boolean;
      consent: Date | null;
      terms_version: string | null;
      terms: Date | null;
      age: Date | null;
    }[]
  >`select daily_goal_minutes as goal, ui_language as lang, time_zone as zone,
       username::text as username, avatar_id, challenge_push_muted, show_supporter_badge,
       username_reset_at is not null as username_reset,
       consent_learning_data_at as consent, terms_version, terms_accepted_at as terms,
       age_confirmed_at as age
      from public.profiles where user_id = ${userId}`;
  const r = rows[0];
  if (!r) return null;
  return {
    dailyGoal: r.goal,
    uiLanguage: r.lang,
    timeZone: r.zone,
    username: r.username,
    avatarId: r.avatar_id,
    challengePushMuted: r.challenge_push_muted,
    showSupporterBadge: r.show_supporter_badge,
    usernameReset: r.username_reset,
    consentLearningDataAt: iso(r.consent),
    termsVersion: r.terms_version,
    termsAcceptedAt: iso(r.terms),
    ageConfirmedAt: iso(r.age),
  };
}

export async function saveGoal(tx: Tx, userId: string, goal: number): Promise<void> {
  await tx`update public.profiles set daily_goal_minutes = ${goal} where user_id = ${userId}`;
}

export async function saveLanguage(tx: Tx, userId: string, lang: string): Promise<void> {
  await tx`update public.profiles set ui_language = ${lang} where user_id = ${userId}`;
}

/**
 * R37, D19: saves a validated username. Uses a savepoint so a unique-constraint collision (another
 * user holds the same name in any letter case) returns 'taken' cleanly without aborting the tx.
 */
export async function saveUsername(
  tx: Tx,
  userId: string,
  username: string,
): Promise<'saved' | 'taken'> {
  try {
    await tx.savepoint(async (sp) => {
      // D80: a username the user chose ends the rename notice.
      await sp`update public.profiles set username = ${username}, username_reset_at = null
                where user_id = ${userId}`;
    });
    return 'saved';
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code === '23505') return 'taken';
    throw e;
  }
}

export async function saveAvatar(tx: Tx, userId: string, avatarId: string): Promise<void> {
  await tx`update public.profiles set avatar_id = ${avatarId} where user_id = ${userId}`;
}

/** D92: the badge setting. Support itself is never written here: only the store checks set it. */
export async function saveShowSupporterBadge(tx: Tx, userId: string, show: boolean): Promise<void> {
  await tx`update public.profiles set show_supporter_badge = ${show} where user_id = ${userId}`;
}

export async function saveChallengePushMuted(
  tx: Tx,
  userId: string,
  muted: boolean,
): Promise<void> {
  await tx`
    update public.profiles set challenge_push_muted = ${muted} where user_id = ${userId}`;
}

/** R27, D22, D57: the three checkboxes, stamped with the server's time and terms version. */
export async function saveConsent(
  tx: Tx,
  userId: string,
  at: string,
  termsVersion: string,
): Promise<void> {
  await tx`
    update public.profiles set consent_learning_data_at = ${at}, terms_version = ${termsVersion},
      terms_accepted_at = ${at}, age_confirmed_at = ${at}
     where user_id = ${userId}`;
}

/* The review queue (R16–R20, D15, D17, D64). Each change takes the user's next `rev`; sync holds
   the user's lock, so the numbers only grow. A removed exercise's row stays, marked deleted. */

type ReviewRow = {
  exercise_id: string;
  course_id: string;
  lesson_id: string;
  level: number;
  due_date: string;
  deleted: boolean;
};

function toItem(r: ReviewRow): ReviewItem {
  return {
    exerciseId: r.exercise_id,
    courseId: r.course_id,
    lessonId: r.lesson_id,
    // The table's check keeps the level between 1 and 5.
    level: r.level as ReviewLevel,
    dueDate: localDate(r.due_date),
  };
}

/** The user's queue (not deleted), sorted by exercise ID. */
export async function readReviewItems(tx: Tx, userId: string): Promise<ReviewItem[]> {
  const rows = await tx<ReviewRow[]>`
    select exercise_id, course_id, lesson_id, level, due_date::text as due_date, deleted
      from public.review_items
     where user_id = ${userId} and not deleted order by exercise_id`;
  return rows.map(toItem);
}

/** The highest change number so far; 0 before the first item. */
export async function readReviewRev(tx: Tx, userId: string): Promise<number> {
  const [row] = await tx<{ rev: string | null }[]>`
    select max(rev)::text as rev from public.review_items where user_id = ${userId}`;
  return Number(row?.rev ?? 0);
}

export async function saveReviewItem(
  tx: Tx,
  userId: string,
  item: ReviewItem,
  rev: number,
  now: string,
): Promise<void> {
  await tx`
    insert into public.review_items
      (user_id, exercise_id, course_id, lesson_id, level, due_date, last_reviewed_at, rev, deleted)
    values (${userId}, ${item.exerciseId}, ${item.courseId}, ${item.lessonId}, ${item.level},
      ${item.dueDate}, ${now}, ${rev}, false)
    on conflict (user_id, exercise_id) do update
      set course_id = excluded.course_id, lesson_id = excluded.lesson_id, level = excluded.level,
          due_date = excluded.due_date, last_reviewed_at = excluded.last_reviewed_at,
          rev = excluded.rev, deleted = false
     where review_items.user_id = ${userId}`;
}

/** D17: the item of a removed exercise is marked deleted, so every phone hears about it. */
export async function deleteReviewItem(
  tx: Tx,
  userId: string,
  exerciseId: string,
  rev: number,
): Promise<void> {
  await tx`
    update public.review_items set deleted = true, rev = ${rev}
     where user_id = ${userId} and exercise_id = ${exerciseId}`;
}

/** D64: what changed after a phone's cursor: items changed, and the IDs of items deleted. */
export async function readReviewChanges(
  tx: Tx,
  userId: string,
  afterRev: number,
): Promise<{ items: ReviewItem[]; deleted: string[] }> {
  const rows = await tx<ReviewRow[]>`
    select exercise_id, course_id, lesson_id, level, due_date::text as due_date, deleted
      from public.review_items
     where user_id = ${userId} and rev > ${afterRev} order by exercise_id`;
  return {
    items: rows.filter((r) => !r.deleted).map(toItem),
    deleted: rows.filter((r) => r.deleted).map((r) => r.exercise_id),
  };
}
