// GENERATED – do not edit. Copied from src/domain/types.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import type { Lang } from './languages.ts';
import type { LocalDate } from './time.ts';

/* The domain's own view of lessons and results. src/domain may not import src/content; a type
   test there checks that a parsed lesson fits these shapes. */

export type { Lang } from './languages.ts';

type ExerciseBase = { readonly id: string; readonly explain: string };

export type MultipleChoice = ExerciseBase & {
  readonly type: 'multiple_choice';
  readonly prompt: string;
  readonly options: readonly string[];
  readonly answer: number;
};
export type TrueFalse = ExerciseBase & {
  readonly type: 'true_false';
  readonly statement: string;
  readonly answer: boolean;
};
export type MatchPairs = ExerciseBase & {
  readonly type: 'match_pairs';
  readonly prompt: string;
  readonly pairs: readonly { readonly left: string; readonly right: string }[];
};
export type OrderEvents = ExerciseBase & {
  readonly type: 'order_events';
  readonly prompt: string;
  /** In the correct order. */
  readonly items: readonly string[];
};
export type FillGap = ExerciseBase & {
  readonly type: 'fill_gap';
  readonly text: string;
  readonly options: readonly string[];
  readonly answer: number;
};

export type Exercise = MultipleChoice | TrueFalse | MatchPairs | OrderEvents | FillGap;

/** What a lesson session needs from a lesson file. */
export type SessionLesson = {
  readonly id: string;
  readonly course: string;
  readonly lang: Lang;
  readonly estMinutes: number;
  readonly exercises: readonly Exercise[];
};

export type SyncState = 'local' | 'pending' | 'accepted' | 'progress_only' | 'rejected';

/**
 * D101: a result the server couldn't read. It stays `pending` on the phone and is tried again
 * after an app update or when the next retry is due.
 */
export type Held = {
  /** The app version that sent it when it was refused. */
  readonly appVersion: string;
  /** The last time it was refused (ISO). */
  readonly lastTry: string;
  /** How many times it was refused: 1 when first held. */
  readonly tries: number;
};

/** One finished lesson or Practice session (docs/architecture.md, "Data on the phone"). */
export type SessionResult = {
  clientResultId: string;
  kind: 'lesson' | 'practice';
  courseId: string;
  lessonId: string | null;
  lang: Lang;
  startedAt: string;
  finishedAt: string;
  timeZone: string;
  localDate: LocalDate;
  estMinutes: number;
  exerciseCount: number;
  mistakes: number;
  wrongExerciseIds: string[];
  isRepeat: boolean;
  practiceAnswers?: { exerciseId: string; correct: boolean }[];
  sync: SyncState;
  flags?: string[];
  /** D63: the account it was made under, set when that account ended with it unsent. */
  owner?: string;
  /** D101: the server couldn't read it; set while it waits for a retry. */
  held?: Held;
};
