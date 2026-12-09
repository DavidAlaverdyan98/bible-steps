import { z } from '../_shared/deps.ts';

/* The sync request (docs/architecture.md, "Sync API"). Unknown fields are refused. Times are any
   short string: an unreadable one is judged and rejected on its own (D52), not refused. */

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
    lang: z.enum(['hy', 'en']),
    startedAt: z.string().max(40),
    finishedAt: z.string().max(40),
    timeZone: z.string().max(64),
    localDate: z.string().max(10),
    estMinutes: z.int().min(0).max(60),
    exerciseCount: z.int().min(0).max(200),
    mistakes: z.int().min(0).max(1000),
    wrongExerciseIds: z.array(id).max(200),
    isRepeat: z.boolean(),
    practiceAnswers: z
      .array(z.strictObject({ exerciseId: id, correct: z.boolean() }))
      .max(200)
      .optional(),
  })
  // The database requires a lesson ID on a lesson result: refuse it here rather than fail later.
  .refine((r) => r.kind !== 'lesson' || r.lessonId !== null, {
    path: ['lessonId'],
    message: 'A lesson result needs its lesson ID.',
  });

export const SyncRequestSchema = z.strictObject({
  timeZone: z.string().max(64).refine(isTimeZone, 'must be an IANA time zone'),
  appVersion: z.string().min(1).max(32),
  results: z.array(ResultPayloadSchema).max(MAX_RESULTS),
});

export type ResultPayload = z.infer<typeof ResultPayloadSchema>;
export type SyncRequest = z.infer<typeof SyncRequestSchema>;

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
  goalMinutes: number;
  goalMet: boolean;
  protected: boolean;
};

export type SyncResponse = {
  verdicts: VerdictOut[];
  state: {
    serverTime: string;
    timeZone: string;
    today: string;
    dailyGoal: number;
    todayMinutes: number;
    goalMetToday: boolean;
    streak: { current: number; longest: number; graceDays: number };
    days: DayOut[];
    courses: {
      courseId: string;
      active: boolean;
      addedAt: string;
      currentLessonId: string;
      completedLessonIds: string[];
    }[];
  };
};
