// GENERATED – do not edit. Copied from src/domain/lessonSession.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { MAX_REPEATS } from './config.ts';
import { correctResponse, grade, type Response } from './grading.ts';
import { err, ok, type Result } from './result.ts';
import { practiceMinutes } from './review.ts';
import { localDateFor } from './time.ts';
import type { Exercise, SessionLesson, SessionResult } from './types.ts';

/* One lesson, step by step (docs/architecture.md; R8, R15, R16, D26). Immutable: every function
   returns a new state. The Intro screen and leaving are the screen's business: leaving simply
   drops the state, so nothing is saved. */

export type Phase = 'answering' | 'feedback' | 'complete';

type QueueItem = { readonly exerciseIndex: number; readonly repeat: number };

export type Feedback = {
  exerciseId: string;
  correct: boolean;
  correctResponse: Response;
  explain: string;
  /** This exercise comes back at the end of the lesson (D26). */
  willRepeat: boolean;
  /** Right answers in a row so far, for "Three in a row!" (D38). */
  rightInARow: number;
};

export type SessionState = {
  readonly lesson: SessionLesson;
  readonly startedAt: string;
  readonly phase: Phase;
  /** The current item first, then what is still to come. */
  readonly queue: readonly QueueItem[];
  readonly answered: number;
  readonly total: number;
  readonly mistakes: number;
  readonly wrongExerciseIds: readonly string[];
  readonly rightInARow: number;
  /** How many times a wrong exercise comes back: D26 in lessons, none in Practice. */
  readonly maxRepeats: number;
};

export type SessionError =
  | { kind: 'wrong-phase'; action: 'answer' | 'next' | 'finish'; phase: Phase }
  | { kind: 'empty-lesson' }
  /** finishedAt or timeZone could not give a date. */
  | { kind: 'bad-time'; finishedAt: string; timeZone: string };

export function start(
  lesson: SessionLesson,
  startedAt: string,
  options: { maxRepeats?: number } = {},
): Result<SessionState, SessionError> {
  if (lesson.exercises.length === 0) return err({ kind: 'empty-lesson' });
  return ok({
    lesson,
    startedAt,
    phase: 'answering',
    queue: lesson.exercises.map((_, i) => ({ exerciseIndex: i, repeat: 0 })),
    answered: 0,
    total: lesson.exercises.length,
    mistakes: 0,
    wrongExerciseIds: [],
    rightInARow: 0,
    maxRepeats: options.maxRepeats ?? MAX_REPEATS,
  });
}

/** The exercise on screen (also during its feedback), or null once the lesson is complete. */
export function currentExercise(state: SessionState): Exercise | null {
  const item = state.phase === 'complete' ? undefined : state.queue[0];
  return item ? (state.lesson.exercises[item.exerciseIndex] ?? null) : null;
}

/** Check: grades the answer. A wrong answer goes to the end of the queue, at most twice (D26). */
export function answer(
  state: SessionState,
  response: Response,
): Result<{ state: SessionState; feedback: Feedback }, SessionError> {
  const item = state.queue[0];
  const exercise = currentExercise(state);
  if (state.phase !== 'answering' || !item || !exercise) {
    return err({ kind: 'wrong-phase', action: 'answer', phase: state.phase });
  }
  const correct = grade(exercise, response);
  const willRepeat = !correct && item.repeat < state.maxRepeats;
  const rightInARow = correct ? state.rightInARow + 1 : 0;
  const repeatItem = { exerciseIndex: item.exerciseIndex, repeat: item.repeat + 1 };
  return ok({
    state: {
      ...state,
      phase: 'feedback',
      queue: willRepeat ? [...state.queue, repeatItem] : state.queue,
      answered: state.answered + 1,
      total: willRepeat ? state.total + 1 : state.total,
      mistakes: correct ? state.mistakes : state.mistakes + 1,
      wrongExerciseIds:
        correct || state.wrongExerciseIds.includes(exercise.id)
          ? state.wrongExerciseIds
          : [...state.wrongExerciseIds, exercise.id],
      rightInARow,
    },
    feedback: {
      exerciseId: exercise.id,
      correct,
      correctResponse: correctResponse(exercise),
      explain: exercise.explain,
      willRepeat,
      rightInARow,
    },
  });
}

/** Continue: the next exercise, or complete when the queue is empty. */
export function next(state: SessionState): Result<SessionState, SessionError> {
  if (state.phase !== 'feedback')
    return err({ kind: 'wrong-phase', action: 'next', phase: state.phase });
  const queue = state.queue.slice(1);
  return ok({ ...state, queue, phase: queue.length > 0 ? 'answering' : 'complete' });
}

/** For the progress bar (D42): answers checked, and exercises plus repeats added so far. */
export function progress(state: SessionState): { done: number; total: number } {
  return { done: state.answered, total: state.total };
}

export type FinishInput = {
  finishedAt: string;
  /** A new UUID, made by the caller (D13). */
  clientResultId: string;
  /** The phone's IANA time zone (D2: before Step 2 the phone's own zone). */
  timeZone: string;
  /** The lesson was finished before (D9); the caller knows from saved results. */
  isRepeat: boolean;
};

/** The one result a finished lesson saves (R8: its estimated minutes count, not screen time). */
export function finish(
  state: SessionState,
  input: FinishInput,
): Result<SessionResult, SessionError> {
  if (state.phase !== 'complete')
    return err({ kind: 'wrong-phase', action: 'finish', phase: state.phase });
  const { lesson } = state;
  const localDate = localDateFor(input.finishedAt, input.timeZone);
  if (!localDate)
    return err({ kind: 'bad-time', finishedAt: input.finishedAt, timeZone: input.timeZone });
  return ok({
    clientResultId: input.clientResultId,
    kind: 'lesson',
    courseId: lesson.course,
    lessonId: lesson.id,
    lang: lesson.lang,
    startedAt: state.startedAt,
    finishedAt: input.finishedAt,
    timeZone: input.timeZone,
    localDate,
    estMinutes: lesson.estMinutes,
    exerciseCount: lesson.exercises.length,
    mistakes: state.mistakes,
    wrongExerciseIds: [...state.wrongExerciseIds],
    isRepeat: input.isRepeat,
    sync: 'local',
  });
}

export type PracticeFinishInput = Omit<FinishInput, 'isRepeat'> & {
  /** D64: the course with the most items in the session. */
  courseId: string;
};

/**
 * The one result a finished Practice session saves (R19, D8): one answer per item, its minutes
 * from the items answered. Start the session with `maxRepeats: 0`, so each item is asked once.
 */
export function finishPractice(
  state: SessionState,
  input: PracticeFinishInput,
): Result<SessionResult, SessionError> {
  if (state.phase !== 'complete')
    return err({ kind: 'wrong-phase', action: 'finish', phase: state.phase });
  const localDate = localDateFor(input.finishedAt, input.timeZone);
  if (!localDate)
    return err({ kind: 'bad-time', finishedAt: input.finishedAt, timeZone: input.timeZone });
  const items = state.lesson.exercises;
  return ok({
    clientResultId: input.clientResultId,
    kind: 'practice',
    courseId: input.courseId,
    lessonId: null,
    lang: state.lesson.lang,
    startedAt: state.startedAt,
    finishedAt: input.finishedAt,
    timeZone: input.timeZone,
    localDate,
    estMinutes: practiceMinutes(items.length),
    exerciseCount: items.length,
    mistakes: state.mistakes,
    wrongExerciseIds: [...state.wrongExerciseIds],
    isRepeat: false,
    practiceAnswers: items.map((e) => ({
      exerciseId: e.id,
      correct: !state.wrongExerciseIds.includes(e.id),
    })),
    sync: 'local',
  });
}
