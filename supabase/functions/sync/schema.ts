import type { ChallengeSummary } from '../_shared/challenges.ts';
import { z } from '../_shared/deps.ts';
import { DEFAULT_LANG, LANGUAGES } from '../_shared/domain/languages.ts';

/* The sync request (docs/architecture.md, "Sync API"). Unknown fields are refused. Times are any
   short string: an unreadable one is judged and rejected on its own (D52), not refused.
   D101: each result is read on its own (read_results.ts), so one the server can't read never
   blocks the others. Strict: the fields needed to judge a result or to store what the review
   queue uses. Lenient (a new or bad value becomes a safe one): fields the server never judges by. */

export const MAX_RESULTS = 50;

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const id = z.string().min(1).max(100);

export const ResultPayloadSchema = z
  .strictObject({
    clientResultId: z.uuid(),
    kind: z.enum(['lesson', 'practice']),
    courseId: id,
    lessonId: id.nullable(),
    // D101: lenient. The server doesn't use them to judge: a new or bad value gets a safe one.
    lang: z.enum(LANGUAGES).catch(DEFAULT_LANG),
    startedAt: z.string().max(40),
    finishedAt: z.string().max(40),
    timeZone: z.string().max(64).catch(''),
    localDate: z.string().max(10).catch(''),
    estMinutes: z.int().min(0).max(60).catch(0),
    mistakes: z.int().min(0).max(1000).catch(0),
    isRepeat: z.boolean().catch(false),
    exerciseCount: z.int().min(0).max(200),
    wrongExerciseIds: z.array(id).max(200),
    practiceAnswers: z
      .array(z.strictObject({ exerciseId: id, correct: z.boolean() }))
      .max(200)
      .optional(),
  })
  // The database requires a lesson ID on a lesson result: refuse it here rather than fail later.
  .refine((r) => r.kind !== 'lesson' || r.lessonId !== null, {
    path: ['lessonId'],
    message: 'A lesson result needs its lesson ID.',
  })
  // D8, D71: a Practice session needs at least one item, and one answer per item.
  .refine(
    (r) =>
      r.kind !== 'practice' ||
      (r.exerciseCount >= 1 && r.practiceAnswers?.length === r.exerciseCount),
    {
      path: ['practiceAnswers'],
      message: 'A Practice result needs at least one answer, one per item.',
    },
  )
  .refine(
    (r) =>
      new Set(r.practiceAnswers?.map((a) => a.exerciseId)).size ===
      (r.practiceAnswers?.length ?? 0),
    { path: ['practiceAnswers'], message: 'Each item is answered once.' },
  );

export const SyncRequestSchema = z.strictObject({
  timeZone: z.string().max(64).refine(isTimeZone, 'must be an IANA time zone'),
  appVersion: z.string().min(1).max(32),
  /** D101: read one by one in read_results.ts. */
  results: z.array(z.unknown()).max(MAX_RESULTS),
  /** D64: the last review change this phone has; without it the whole queue comes back. */
  reviewCursor: z.int().min(0).optional(),
});

export type ResultPayload = z.infer<typeof ResultPayloadSchema>;
/** The request with only the results the server could read. */
export type SyncRequest = Omit<z.infer<typeof SyncRequestSchema>, 'results'> & {
  results: ResultPayload[];
};

export type VerdictOut = {
  clientResultId: string;
  status: 'accepted' | 'progress_only' | 'rejected';
  flags: string[];
  localDate: string;
  minutes: number;
};

export type DayOut = {
  date: string;
  minutes: number;
  /** Accepted lessons and Practice sessions that day: 1 or more makes a streak day (D71). */
  sessions: number;
  goalMinutes: number;
  goalMet: boolean;
  protected: boolean;
};

export type ReviewItemOut = {
  exerciseId: string;
  courseId: string;
  lessonId: string;
  level: number;
  dueDate: string;
};

/** D64: the whole queue (`full`) or the changes after the phone's cursor. */
export type ReviewOut = {
  cursor: number;
  full: boolean;
  items: ReviewItemOut[];
  deleted: string[];
};

export type SyncResponse = {
  verdicts: VerdictOut[];
  /** D101: results the server couldn't read: not judged, not stored; the phone keeps them. */
  unreadable: string[];
  /** D101: lessons behind an unreadable one of their course: not judged yet, sent again later. */
  deferred: string[];
  review: ReviewOut;
  state: {
    serverTime: string;
    timeZone: string;
    today: string;
    dailyGoal: number;
    todayMinutes: number;
    goalMetToday: boolean;
    /** graceDays is always 0 (D71); sent until phones without D71 are gone. */
    streak: { current: number; longest: number; graceDays: 0 };
    days: DayOut[];
    courses: {
      courseId: string;
      active: boolean;
      addedAt: string;
      currentLessonId: string;
      completedLessonIds: string[];
    }[];
    /** D86: all-time totals for Me: different lessons finished, official minutes, best streak, first day. */
    totals: { lessons: number; minutes: number; bestStreak: number; firstDay: string | null };
    /** R20: items due today in active courses, never the queue's total. */
    reviewDueToday: number;
    /** Step 4 (D78): the user's challenges, joined and invited; left out if reading them failed. */
    challenges?: ChallengeSummary[];
  };
};
