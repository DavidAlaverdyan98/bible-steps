import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { env } from '@/config/env';
import { getLesson, getLessons, type LessonEntry } from '@/content/loader';
import { dailyTotals, dayRecords, goalFor, goalMet, minutesByCourse } from '@/domain/dailyGoal.ts';
import { counted, forecast, type PhoneFlag } from '@/domain/pace.ts';
import { computeStreak, type StreakState } from '@/domain/streak.ts';
import { visibleTo } from '@/domain/ownership.ts';
import {
  doneLessonIds,
  isUnsent,
  type OfficialState,
  previewMinutes,
  previewResult,
  previewStreak,
} from '@/domain/preview.ts';
import { completedOnServer, lessonToRedo, waitingOnPhone } from '@/domain/syncOrder.ts';
import type { LocalDate } from '@/domain/time.ts';
import { courseLessonStates, type LessonState } from '@/domain/unlock.ts';
import type { Lang, SessionResult } from '@/domain/types.ts';
import { toLang } from '@/domain/languages.ts';
import { useToday } from '@/lib/clock';
import { log } from '@/lib/log';

import { useAccount } from './account';
import { usePacks } from './packs';
import { useProgress } from './progress';
import { useServer, type SyncProblem, type SyncStatus } from './server';
import { useSettings } from './settings';

/* What Home shows, computed from saved results with the src/domain rules (D31). Each hook reads
   whole store slices that only change when something is saved, then derives with useMemo. With an
   official snapshot from the server (R29) they show it plus the results not sent yet (D60). Only
   the signed-in user's results count: lessons kept from another account are hidden (D63). */

/** D63: the results that belong to whoever is signed in (or to nobody yet, D18). */
export function useMyResults(): SessionResult[] {
  const results = useProgress((s) => s.results);
  const userId = useAccount((s) => s.userId);
  return useMemo(() => visibleTo(results, userId), [results, userId]);
}

/** R8, R29: a day's minutes: the official ones and the unsent results, or this phone's alone. */
export function minutesOn(
  results: readonly SessionResult[],
  snapshot: OfficialState | null,
  date: LocalDate,
): number {
  return snapshot
    ? previewMinutes(snapshot, results, date)
    : (dailyTotals(counted(results)).get(date) ?? 0);
}

/** D2, R29: a fresh reply defines today even when the phone clock or zone differs. */
export function useProgressDay() {
  const snapshot = useServer((s) => s.snapshot);
  const at = useServer((s) => s.lastSyncAt);
  return useToday(snapshot, at);
}

export function usePreviewResults() {
  const results = useMyResults();
  const snapshot = useServer((s) => s.snapshot);
  const at = useServer((s) => s.lastSyncAt);
  return useMemo(() => results.map((r) => previewResult(r, snapshot, at)), [results, snapshot, at]);
}

/** R8: minutes counted today. */
export function useTodayMinutes(): number {
  const today = useProgressDay();
  const results = usePreviewResults();
  const snapshot = useServer((s) => s.snapshot);
  return useMemo(() => minutesOn(results, snapshot, today), [results, snapshot, today]);
}

/** R9: today's minutes per course, from this phone's lessons (a suggestion only, D14). */
export function useTodayByCourse(): ReadonlyMap<string, number> {
  const today = useProgressDay();
  const results = usePreviewResults();
  return useMemo(() => minutesByCourse(counted(results), today), [results, today]);
}

/** R10: today's goal is met (the goal that applies today, D1). */
export function useGoalMet(): boolean {
  const today = useProgressDay();
  const minutes = useTodayMinutes();
  const history = useSettings((s) => s.goalHistory);
  return goalMet(minutes, goalFor(history, today));
}

/** D1, D40: the goal that applies today, in minutes. */
export function useTodayGoal(): number {
  const today = useProgressDay();
  const history = useSettings((s) => s.goalHistory);
  return goalFor(history, today);
}

/** R10, D71: the streak as of `date`: official snapshot plus unsent results, or this phone alone. */
export function streakOn(
  results: readonly SessionResult[],
  snapshot: OfficialState | null,
  date: LocalDate,
): StreakState {
  // One record per day either way, so the duplicate-date error can't happen here.
  const r = snapshot
    ? previewStreak(snapshot, results, date)
    : computeStreak(dayRecords(results), date);
  if (r.ok) return r.value;
  log.warn(`Streak not computed: ${r.error.kind}`);
  return { current: 0, longest: 0, lastStreakDate: null };
}

/** R10, D71: the streak as of today: days in a row with a finished lesson or Practice. */
export function useStreak(): StreakState {
  const today = useProgressDay();
  const results = usePreviewResults();
  const snapshot = useServer((s) => s.snapshot);
  return useMemo(() => streakOn(results, snapshot, today), [results, snapshot, today]);
}

/** The language lessons are shown in: the app's language (R1). */
export function useContentLanguage(): Lang {
  const { i18n } = useTranslation();
  return toLang(i18n.language);
}

export type LessonWithState = { entry: LessonEntry; state: LessonState };

/** R4, D16, D41: a course's lessons in order, each done, current or locked; none for null. */
export function useLessonStates(courseId: string | null): LessonWithState[] {
  const lang = useContentLanguage();
  const results = useMyResults();
  const snapshot = useServer((s) => s.snapshot);
  // R22: recomputed when downloaded packs change.
  const packsRevision = usePacks((s) => s.revision);
  const entries = useMemo(() => {
    void packsRevision; // a dependency only: getLessons reads the packs it stands for
    if (courseId === null) return [];
    const r = getLessons(courseId, lang, env.contentChannel);
    if (!r.ok) {
      log.warn(`No lessons for ${courseId}: ${r.error.kind}`);
      return [];
    }
    return r.value;
  }, [courseId, lang, packsRevision]);
  return useMemo(() => {
    const done = courseId === null ? [] : doneLessonIds(snapshot, results, courseId);
    const states = new Map(
      // R4, D41; D98: People of the Bible opens per person.
      courseLessonStates(
        courseId ?? '',
        entries.map((e) => ({ id: e.lesson.id, level: e.lesson.level })),
        done,
      ).map((s) => [s.id, s.state]),
    );
    return entries.map((entry) => ({ entry, state: states.get(entry.lesson.id) ?? 'locked' }));
  }, [entries, results, snapshot, courseId]);
}

/** R4, D41: the lesson "Continue" opens, or null when the course is finished. */
export function useNextLesson(courseId: string | null): LessonEntry | null {
  const lessons = useLessonStates(courseId);
  return lessons.find((l) => l.state === 'current')?.entry ?? null;
}

/** S04: nothing done yet, on this phone or (signed in) on the account. */
export function useFirstDay(): boolean {
  const none = useMyResults().length === 0;
  const serverHasSome = useServer(
    (s) =>
      s.snapshot !== null &&
      (s.snapshot.days.length > 0 ||
        s.snapshot.courses.some((c) => c.completedLessonIds.length > 0)),
  );
  return none && !serverHasSome;
}

/** Signed in with consent: results are sent (R27). */
function useSyncing(): boolean {
  return useAccount((s) => s.userId !== null && s.consent === 'none');
}

const NONE: readonly PhoneFlag[] = [];

/**
 * R30, D11, D71: why a result adds no minutes or streak day: the server's flags once it judged it
 * `progress_only`, or the phone's forecast while it is unsent (`too_fast`, `rate_limit`). Empty
 * when it counts (or is gone).
 */
export function useNotCounted(clientResultId: string): readonly string[] {
  const results = useMyResults();
  return useMemo(() => {
    const r = results.find((x) => x.clientResultId === clientResultId);
    if (!r || r.sync === 'accepted') return NONE;
    if (r.sync === 'progress_only' || r.sync === 'rejected') return r.flags ?? NONE;
    return forecast(results).get(r) ?? NONE;
  }, [results, clientResultId]);
}

/** D61: what Complete says about a result; null when not signed in or the result is gone. */
export type SaveState = 'saved' | 'saving' | 'later' | 'retry' | 'onPhone' | null;

/**
 * D61, D100: S09's quiet note for one result, saying only what is true. "Will save when you're
 * online" only when the last sync failed because the phone has no network.
 */
export function saveStateOf(
  sync: SessionResult['sync'] | undefined,
  status: SyncStatus,
  problem: SyncProblem | null,
  /** D101: held, or waiting behind a held lesson: it stays on the phone for now. */
  waiting = false,
): SaveState {
  if (sync === undefined) return null;
  if (sync === 'accepted' || sync === 'progress_only') return 'saved';
  if (status === 'syncing') return 'saving';
  if (waiting) return 'onPhone';
  if (problem === null) return 'saving';
  switch (problem) {
    case 'offline':
      return 'later';
    case 'unreachable':
    case 'server':
      return 'retry';
    case 'refused':
    case 'signed_out':
      return 'onPhone';
  }
}

/** D101: the lesson IDs the server has as completed, from this phone's verdicts and its snapshot. */
function useCompletedOnServer(): { results: SessionResult[]; completed: Set<string> } {
  const results = useProgress((s) => s.results);
  const courses = useServer((s) => s.snapshot?.courses);
  return useMemo(
    () => ({
      results,
      completed: completedOnServer(
        results,
        (courses ?? []).flatMap((c) => c.completedLessonIds),
      ),
    }),
    [results, courses],
  );
}

export function useSaveState(clientResultId: string): SaveState {
  const syncing = useSyncing();
  const sync = useProgress((s) => s.results.find((r) => r.clientResultId === clientResultId)?.sync);
  const status = useServer((s) => s.status);
  const problem = useServer((s) => s.problem);
  const { results, completed } = useCompletedOnServer();
  const waiting = useMemo(
    () => waitingOnPhone(results, completed).has(clientResultId),
    [results, completed, clientResultId],
  );
  return syncing ? saveStateOf(sync, status, problem, waiting) : null;
}

/**
 * D101: a lesson the server still refused after its first retry, for Me's "do it again" line; its
 * title in the app's language. Null when there is none, or when not signed in.
 */
export function useLessonToRedo(): { lessonId: string; title: string } | null {
  const syncing = useSyncing();
  const lang = useContentLanguage();
  const { results, completed } = useCompletedOnServer();
  return useMemo(() => {
    const stuck = syncing ? lessonToRedo(results, completed) : null;
    if (!stuck?.lessonId) return null;
    const entry = getLesson(stuck.lessonId, lang, env.contentChannel);
    return {
      lessonId: stuck.lessonId,
      title: entry.ok ? entry.value.lesson.title : stuck.lessonId,
    };
  }, [syncing, results, completed, lang]);
}

/** S10, D61: Me's sync status; null when not signed in. */
export type SyncSummary = { waiting: number; lastSyncAt: string | null; notSaved: number };

export function useSyncSummary(): SyncSummary | null {
  const syncing = useSyncing();
  const waiting = useMyResults().filter(isUnsent).length;
  const notSaved = useProgress((s) => s.rejected.length);
  const lastSyncAt = useServer((s) => s.lastSyncAt);
  return syncing ? { waiting, lastSyncAt, notSaved } : null;
}
