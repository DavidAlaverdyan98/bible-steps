import type { TransactionSql } from '../_shared/deps.ts';
import { LATE_WINDOW_HOURS } from '../_shared/domain/config.ts';
import { dailyActivity, type GoalChange } from '../_shared/domain/dailyGoal.ts';
import {
  flagsForReview,
  judgeBatch,
  readableTime,
  type Flag,
  type ResultToJudge,
} from '../_shared/domain/serverChecks.ts';
import {
  applyResult,
  dueItems,
  removedExercises,
  type ReviewItem,
} from '../_shared/domain/review.ts';
import { computeStreak, type DayRecord } from '../_shared/domain/streak.ts';
import { addDays, localDate, localDateFor, type LocalDate } from '../_shared/domain/time.ts';
import { applyTimeZoneReport } from '../_shared/domain/timeZone.ts';
import { highestUnlockedId } from '../_shared/domain/unlock.ts';
import type { ReviewOut, SyncRequest, SyncResponse, VerdictOut } from './schema.ts';
import * as store from '../_shared/store.ts';
import { CHALLENGE_STEPS, optionalStep, type ChallengeSteps } from './challenge_steps.ts';
import type { PushOut } from '../_shared/push.ts';

/* One sync, inside one transaction locked on the user (docs/architecture.md, "Sync API"). */

export type RunOutcome =
  /** `pushes`: target-reached notifications, sent after the commit (R40, D79). */
  | { ok: true; response: SyncResponse; pushes: PushOut[] }
  | { ok: false; status: number; code: string; message: string };

const MS_PER_HOUR = 3_600_000;
const STATE_DAYS = 35;

/** A stored result's first verdict, sent again (D13). `late` isn't stored (D45): re-derive it. */
function storedVerdict(r: store.StoredResult): VerdictOut {
  const late =
    r.status === 'progress_only' &&
    Date.parse(r.receivedAt) - Date.parse(r.finishedAt) > LATE_WINDOW_HOURS * MS_PER_HOUR;
  return {
    clientResultId: r.clientResultId,
    status: r.status,
    flags: late ? [...r.flags, 'late'] : r.flags,
    localDate: r.localDate,
    minutes: r.minutes,
  };
}

export async function runSync(
  tx: TransactionSql,
  userId: string,
  request: SyncRequest,
  now: string,
  challengeSteps: ChallengeSteps = CHALLENGE_STEPS,
): Promise<RunOutcome> {
  await store.lockUser(tx, userId);
  const profile = await store.readProfile(tx, userId);
  if (!profile) return { ok: false, status: 404, code: 'no_profile', message: 'No profile.' };
  if (!profile.consented) {
    return { ok: false, status: 403, code: 'consent_required', message: 'Accept the terms first.' };
  }

  // 1. The time zone report (R32, D3, D50).
  const zone = applyTimeZoneReport(
    profile.timeZone,
    profile.timeZoneChangedAt,
    request.timeZone,
    now,
  );
  const protectedDates = new Set<LocalDate>();
  if (zone.kind === 'change') {
    await store.saveTimeZone(tx, userId, { from: zone.from, to: zone.timeZone, at: now });
    if (zone.protectedDate) protectedDates.add(zone.protectedDate);
  }
  const timeZone = zone.timeZone;
  const today = timeZone === null ? null : localDateFor(now, timeZone);
  if (timeZone === null || today === null) {
    return { ok: false, status: 400, code: 'invalid_time_zone', message: 'Unknown time zone.' };
  }

  // 2. Results seen before keep their first verdict (D13).
  const stored = await store.readStored(
    tx,
    userId,
    request.results.map((r) => r.clientResultId),
  );
  const storedById = new Map(stored.map((r) => [r.clientResultId, storedVerdict(r)]));
  const fresh = request.results.filter((r) => !storedById.has(r.clientResultId));

  // 3. Judge the new ones, oldest first (D48), against the server's own facts.
  const catalog = await store.readCatalog(tx);
  const completed = await store.readCompleted(tx, userId);
  // Only times the database can store (D52); an unreadable one is judged invalid_time anyway.
  const finishTimes = fresh.flatMap((r) => readableTime(r.finishedAt) ?? []);
  const since = new Date(Math.min(Date.parse(now), ...finishTimes) - MS_PER_HOUR).toISOString();
  const toJudge: ResultToJudge[] = fresh.map((r) => ({
    clientResultId: r.clientResultId,
    kind: r.kind,
    courseId: r.courseId,
    lessonId: r.lessonId,
    startedAt: r.startedAt,
    finishedAt: r.finishedAt,
    exerciseCount: r.exerciseCount,
  }));
  const judged = judgeBatch(toJudge, {
    now,
    timeZone,
    catalog,
    completedLessonIds: new Set(completed.map((c) => c.lessonId)),
    recentAccepted: await store.readRecentAccepted(tx, userId, since),
  });
  if (!judged.ok) {
    return { ok: false, status: 400, code: 'invalid_time_zone', message: 'Unknown time zone.' };
  }

  // 4. Store each verdict; collect touched days and courses.
  const payloadById = new Map(fresh.map((r) => [r.clientResultId, r]));
  const touchedDates = new Set<LocalDate>(protectedDates);
  const touchedCourses = new Set<string>();
  const completedNow = [...completed];
  const newVerdicts = new Map<string, VerdictOut>();
  for (const { clientResultId, verdict } of judged.value) {
    const p = payloadById.get(clientResultId);
    if (!p) continue;
    const unreadable = verdict.flags.includes('invalid_time');
    await store.insertResult(tx, userId, {
      clientResultId,
      kind: p.kind,
      lessonId: p.lessonId,
      courseId: p.courseId,
      // D54: an unreadable time is stored as the time it arrived.
      startedAt: unreadable ? now : new Date(p.startedAt).toISOString(),
      finishedAt: unreadable ? now : new Date(p.finishedAt).toISOString(),
      receivedAt: now,
      localDate: verdict.localDate,
      minutes: verdict.minutes,
      exerciseCount: p.exerciseCount,
      mistakes: p.mistakes,
      isRepeat: verdict.isRepeat,
      status: verdict.status,
      flags: flagsForReview(verdict.flags),
    });
    if (verdict.status === 'accepted') touchedDates.add(verdict.localDate);
    if (p.kind === 'lesson' && p.lessonId !== null && verdict.status !== 'rejected') {
      completedNow.push({ courseId: p.courseId, lessonId: p.lessonId });
      touchedCourses.add(p.courseId);
    }
    newVerdicts.set(clientResultId, {
      clientResultId,
      status: verdict.status,
      flags: verdict.flags satisfies Flag[],
      localDate: verdict.localDate,
      minutes: verdict.minutes,
    });
  }

  // 4b. Challenge points, recounted on every sync while a joined challenge still counts, so a
  // join made during an earlier sync is never missed (R39, D78). A failure here never fails the sync.
  const reached = await optionalStep(tx, 'recount', (sp) =>
    challengeSteps.recount(sp, userId, now),
  );
  // R40: the single target-reached notice, for challenges this sync moved to `completed` (D78).
  const pushes =
    reached && reached.length > 0
      ? ((await optionalStep(tx, 'notices', (sp) => challengeSteps.notices(sp, reached))) ?? [])
      : [];

  // 5. The review queue (R16–R18, D11, D15, D17): every result that wasn't rejected, oldest first.
  const before = await store.readReviewItems(tx, userId);
  let queue: ReviewItem[] = before;
  const exercisesOf = new Map(catalog.map((l) => [l.lessonId, new Set(l.exerciseIds)]));
  for (const { clientResultId, verdict } of judged.value) {
    const p = payloadById.get(clientResultId);
    if (!p || verdict.status === 'rejected') continue;
    // Only exercises of that lesson, once its list is published (D17).
    const listed = p.lessonId === null ? undefined : exercisesOf.get(p.lessonId);
    const wrong =
      listed && listed.size > 0
        ? p.wrongExerciseIds.filter((id) => listed.has(id))
        : p.wrongExerciseIds;
    queue = applyResult(queue, {
      kind: p.kind,
      courseId: p.courseId,
      lessonId: p.lessonId,
      localDate: verdict.localDate,
      wrongExerciseIds: wrong,
      practiceAnswers: p.practiceAnswers,
    });
  }
  const removed = new Set(removedExercises(queue, catalog));
  queue = queue.filter((i) => !removed.has(i.exerciseId));
  const review = await saveReview(tx, userId, before, queue, removed, now, request.reviewCursor);

  // 6. Enrollment points at the highest unlocked lesson (D16, D41).
  for (const courseId of touchedCourses) {
    const ordered = catalog
      .filter((l) => l.courseId === courseId)
      .sort((a, b) => a.level - b.level || a.position - b.position)
      .map((l) => l.lessonId);
    const done = completedNow.filter((c) => c.courseId === courseId).map((c) => c.lessonId);
    const current = highestUnlockedId(ordered, done);
    if (current) await store.saveEnrollment(tx, userId, courseId, current, now);
  }

  // 7. Rebuild the touched days (D1, D49, D53) and replay the streak (D4).
  await store.healSessions(tx, userId); // D71: rows from the deploy window
  const days = new Map((await store.readDays(tx, userId)).map((d) => [d.date, d]));
  if (touchedDates.size > 0) {
    // Each recorded day is a goal "change" on that date; today always uses the current goal.
    const history: GoalChange[] = [...days.values()].map((d) => ({
      from: localDate(d.date),
      minutes: d.goalMinutes,
    }));
    history.push({ from: today, minutes: profile.goal });
    const dates = [...touchedDates];
    // A day before every recorded day has no earlier goal: it uses the current one (D53).
    const firstNew = dates.reduce((a, b) => (b < a ? b : a));
    const firstRecorded = [...days.keys()].reduce<string | null>(
      (a, b) => (a === null || b < a ? b : a),
      null,
    );
    if (firstRecorded === null || firstNew < firstRecorded) {
      history.push({ from: firstNew, minutes: profile.goal });
    }
    const accepted = await store.readAcceptedMinutes(tx, userId, dates);
    const isProtected = dates.filter((d) => protectedDates.has(d) || days.get(d)?.protected);
    for (const day of dailyActivity(
      accepted.map((a) => ({ localDate: localDate(a.localDate), minutes: a.minutes })),
      history,
      isProtected,
    )) {
      // The stored row only: `studied` is derived from sessions and stays out of the reply.
      const row: store.DayRow = {
        date: day.date,
        minutes: day.minutes,
        sessions: day.sessions,
        goalMinutes: day.goalMinutes,
        goalMet: day.goalMet,
        protected: day.protected,
      };
      await store.saveDay(tx, userId, row);
      days.set(row.date, row);
    }
  }

  const records: DayRecord[] = [...days.values()].map((d) => ({
    date: localDate(d.date),
    studied: d.sessions > 0,
    protected: d.protected,
  }));
  const replay = computeStreak(records, today);
  if (!replay.ok) return { ok: false, status: 500, code: 'internal', message: 'Try again later.' };
  await store.saveStreak(tx, userId, replay.value, now);

  // 8. The official state.
  const enrollments = await store.readEnrollments(tx, userId);
  const todayRow = days.get(today);
  const todayMinutes = todayRow?.minutes ?? 0;
  const firstShown = addDays(today, -(STATE_DAYS - 1));
  const activeCourses = new Set(enrollments.filter((e) => e.active).map((e) => e.courseId));
  // Left out of the reply if they fail: the phone keeps what it shows until the next sync.
  const challenges = await optionalStep(tx, 'summaries', (sp) =>
    challengeSteps.summaries(sp, userId, now),
  );
  return {
    ok: true,
    pushes,
    response: {
      verdicts: request.results
        .map((r) => storedById.get(r.clientResultId) ?? newVerdicts.get(r.clientResultId))
        .filter((v, i, all): v is VerdictOut => v !== undefined && all.indexOf(v) === i),
      review,
      state: {
        serverTime: now,
        timeZone,
        today,
        dailyGoal: profile.goal,
        todayMinutes,
        goalMetToday: todayMinutes >= profile.goal,
        streak: {
          current: replay.value.current,
          longest: replay.value.longest,
          graceDays: 0,
        },
        days: [...days.values()]
          .filter((d) => d.date >= firstShown && d.date <= today)
          .sort((a, b) => a.date.localeCompare(b.date)),
        courses: enrollments.map((e) => ({
          ...e,
          completedLessonIds: [
            ...new Set(
              completedNow.filter((c) => c.courseId === e.courseId).map((c) => c.lessonId),
            ),
          ].sort(),
        })),
        reviewDueToday: dueItems(queue, today).filter((i) => activeCourses.has(i.courseId)).length,
        ...(challenges === undefined ? {} : { challenges }),
      },
    },
  };
}

const sameItem = (a: ReviewItem, b: ReviewItem) =>
  a.level === b.level &&
  a.dueDate === b.dueDate &&
  a.courseId === b.courseId &&
  a.lessonId === b.lessonId;

/**
 * Writes what changed in the queue, each change with the next number, and answers the phone (D64):
 * the whole queue without a cursor (or with one the server never gave), else only the changes
 * after it.
 */
async function saveReview(
  tx: TransactionSql,
  userId: string,
  before: readonly ReviewItem[],
  after: readonly ReviewItem[],
  removed: ReadonlySet<string>,
  now: string,
  cursor: number | undefined,
): Promise<ReviewOut> {
  const old = new Map(before.map((i) => [i.exerciseId, i]));
  let rev = await store.readReviewRev(tx, userId);
  for (const item of after) {
    const was = old.get(item.exerciseId);
    if (was && sameItem(was, item)) continue;
    rev += 1;
    await store.saveReviewItem(tx, userId, item, rev, now);
  }
  for (const exerciseId of removed) {
    // Only rows that exist: an item added and removed in this same sync was never written.
    if (!old.has(exerciseId)) continue;
    rev += 1;
    await store.deleteReviewItem(tx, userId, exerciseId, rev);
  }
  if (cursor === undefined || cursor > rev) {
    return { cursor: rev, full: true, items: [...after], deleted: [] };
  }
  return { cursor: rev, full: false, ...(await store.readReviewChanges(tx, userId, cursor)) };
}
