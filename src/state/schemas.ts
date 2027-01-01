import { z } from 'zod';

import { GOAL_OPTIONS } from '@/domain/config.ts';
import { LANGUAGES } from '@/domain/languages.ts';
import { parseLocalDate, type LocalDate } from '@/domain/time.ts';
import type { ReviewDelta, ReviewItem, ReviewQueue } from '@/domain/review.ts';
import type { SessionResult } from '@/domain/types.ts';

/* What a saved store may contain. Saved data is checked with these when the app starts (D43). */


export const LocalDateSchema = z.custom<LocalDate>(
  (v) => typeof v === 'string' && parseLocalDate(v) !== null,
  'must be a date like 2027-01-31',
);

export const SessionResultSchema: z.ZodType<SessionResult> = z.object({
  clientResultId: z.string().min(1),
  kind: z.enum(['lesson', 'practice']),
  courseId: z.string().min(1),
  lessonId: z.string().min(1).nullable(),
  lang: z.enum(LANGUAGES),
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime(),
  timeZone: z.string().min(1),
  localDate: LocalDateSchema,
  estMinutes: z.number().nonnegative(),
  exerciseCount: z.int().nonnegative(),
  mistakes: z.int().nonnegative(),
  wrongExerciseIds: z.array(z.string()),
  isRepeat: z.boolean(),
  practiceAnswers: z.array(z.object({ exerciseId: z.string(), correct: z.boolean() })).optional(),
  sync: z.enum(['local', 'pending', 'accepted', 'progress_only', 'rejected']),
  flags: z.array(z.string()).optional(),
  owner: z.string().min(1).optional(),
  held: z
    .object({ appVersion: z.string(), lastTry: z.iso.datetime(), tries: z.int().positive() })
    .optional(),
});

export const SettingsDataSchema = z.object({
  uiLanguage: z.enum(LANGUAGES).nullable(),
  dailyGoal: z.literal(GOAL_OPTIONS),
  goalHistory: z.array(z.object({ from: LocalDateSchema, minutes: z.literal(GOAL_OPTIONS) })),
  onboardingDone: z.boolean(),
  activeCourses: z.array(
    z.object({ courseId: z.string().min(1), addedAt: z.iso.datetime(), active: z.boolean() }),
  ),
  /** R21, D66: kept on this phone only; never sent to the server. */
  reminders: z.object({
    enabled: z.boolean(),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    /** S17 has been shown (Yes or Not now): it is never shown again. */
    asked: z.boolean(),
  }),
  /** D37, D73: short sound effects, on by default; kept on this phone only (R26). */
  soundEffects: z.boolean(),
  /**
   * D104: when S11 was last offered without an account, or its Home reminder closed ("Not now").
   * Missing in settings saved before D104.
   */
  signUpAskedAt: z.iso.datetime().nullable().default(null),
  /**
   * D106: the course Home shows, as last chosen (Courses, the switcher, a finished level). Kept on
   * this phone only. Missing in settings saved before D106: Home suggests one (R9).
   */
  homeCourseId: z.string().min(1).nullable().default(null),
});

export type SettingsData = z.infer<typeof SettingsDataSchema>;

/** The official snapshot from the sync reply (docs/architecture.md, "Sync API"). */
export const ServerStateSchema = z.object({
  serverTime: z.string(),
  timeZone: z.string(),
  today: LocalDateSchema,
  dailyGoal: z.number(),
  todayMinutes: z.number(),
  goalMetToday: z.boolean(),
  // The server still sends graceDays: 0 for older phones; it is dropped here (D71).
  streak: z.object({
    current: z.int().nonnegative(),
    longest: z.int().nonnegative(),
  }),
  days: z.array(
    z
      .object({
        date: LocalDateSchema,
        minutes: z.number().nonnegative(),
        /** D71. Missing in snapshots saved, or sent by a server, before D71. */
        sessions: z.int().nonnegative().optional(),
        goalMinutes: z.number().positive(),
        goalMet: z.boolean(),
        protected: z.boolean(),
      })
      // Before D71 only accepted sessions added minutes: minutes then mean at least one session.
      .transform((d) => ({ ...d, sessions: d.sessions ?? (d.minutes > 0 ? 1 : 0) })),
  ),
  courses: z.array(
    z.object({
      courseId: z.string(),
      active: z.boolean(),
      /** Missing in snapshots saved before Step 3. */
      addedAt: z.string().optional(),
      currentLessonId: z.string().nullable(),
      completedLessonIds: z.array(z.string()),
    }),
  ),
  /** R20: items due today on the server; missing before Step 3. */
  reviewDueToday: z.int().nonnegative().optional(),
  /** D86: all-time totals for Me; missing from a server before D86. */
  totals: z
    .object({
      lessons: z.int().nonnegative(),
      minutes: z.number().nonnegative(),
      bestStreak: z.int().nonnegative(),
      firstDay: LocalDateSchema.nullable(),
    })
    .optional(),
});
export type ServerState = z.infer<typeof ServerStateSchema>;

export const ReviewItemSchema: z.ZodType<ReviewItem> = z.object({
  exerciseId: z.string().min(1),
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
  level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  dueDate: LocalDateSchema,
});

/** D64: the sync reply's review part: the whole queue, or what changed after the cursor. */
export const ReviewDeltaSchema: z.ZodType<ReviewDelta> = z.object({
  cursor: z.int().nonnegative(),
  full: z.boolean(),
  items: z.array(ReviewItemSchema),
  deleted: z.array(z.string()),
});

/** The official review queue saved on the phone, with the cursor of its last change (D64). */
export const ReviewQueueSchema: z.ZodType<ReviewQueue> = z.object({
  cursor: z.int().nonnegative(),
  items: z.array(ReviewItemSchema),
});

/** D11, D61: a result the server refused, kept only to say so quietly on Me. */
export const RejectedNoteSchema = z.object({
  lessonId: z.string().nullable(),
  localDate: LocalDateSchema,
  flags: z.array(z.string()),
});
export type RejectedNote = z.infer<typeof RejectedNoteSchema>;
