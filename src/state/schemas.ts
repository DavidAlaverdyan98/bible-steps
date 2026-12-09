import { z } from 'zod';

import { GOAL_OPTIONS } from '@/domain/config.ts';
import { parseLocalDate, type LocalDate } from '@/domain/time.ts';
import type { SessionResult } from '@/domain/types.ts';

/* What a saved store may contain. Saved data is checked with these when the app starts (D43). */

const LANGS = ['hy', 'en'] as const;

export const LocalDateSchema = z.custom<LocalDate>(
  (v) => typeof v === 'string' && parseLocalDate(v) !== null,
  'must be a date like 2027-01-31',
);

export const SessionResultSchema: z.ZodType<SessionResult> = z.object({
  clientResultId: z.string().min(1),
  kind: z.enum(['lesson', 'practice']),
  courseId: z.string().min(1),
  lessonId: z.string().min(1).nullable(),
  lang: z.enum(LANGS),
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
});

export const SettingsDataSchema = z.object({
  uiLanguage: z.enum(LANGS).nullable(),
  dailyGoal: z.literal(GOAL_OPTIONS),
  goalHistory: z.array(z.object({ from: LocalDateSchema, minutes: z.literal(GOAL_OPTIONS) })),
  onboardingDone: z.boolean(),
  activeCourses: z.array(
    z.object({ courseId: z.string().min(1), addedAt: z.iso.datetime(), active: z.boolean() }),
  ),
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
  streak: z.object({
    current: z.int().nonnegative(),
    longest: z.int().nonnegative(),
    graceDays: z.int().nonnegative(),
  }),
  days: z.array(
    z.object({
      date: LocalDateSchema,
      minutes: z.number().nonnegative(),
      goalMinutes: z.number().positive(),
      goalMet: z.boolean(),
      protected: z.boolean(),
    }),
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
});
export type ServerState = z.infer<typeof ServerStateSchema>;

/** D11, D61: a result the server refused, kept only to say so quietly on Me. */
export const RejectedNoteSchema = z.object({
  lessonId: z.string().nullable(),
  localDate: LocalDateSchema,
  flags: z.array(z.string()),
});
export type RejectedNote = z.infer<typeof RejectedNoteSchema>;
