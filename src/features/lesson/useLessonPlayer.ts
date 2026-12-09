import { useRef, useState } from 'react';

import type { LessonEntry } from '@/content/loader';
import {
  answer,
  currentExercise,
  finish,
  next,
  progress,
  start,
  type Feedback,
  type SessionState,
} from '@/domain/lessonSession.ts';
import { visibleTo } from '@/domain/ownership.ts';
import { displayOrder, type Random } from '@/domain/shuffle.ts';
import type { SessionLesson, SessionResult } from '@/domain/types.ts';
import { deviceTimeZone, now } from '@/lib/clock';
import { newId } from '@/lib/ids';
import { log } from '@/lib/log';
import { moments as appMoments, type MomentResult, type Moments } from '@/lib/moments';
import { useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';

import { isPlayable, responseFor, type PlayableExercise } from '../exercises/choice';

/* One lesson from Intro to Complete (R8, R15, R16, D26). The session lives only in this hook's
   state: leaving the screen drops it, so nothing is saved (D31). */

export type Checked = { feedback: Feedback; moment: MomentResult; chosen: number };

export type PlayerStage =
  | { name: 'intro' }
  | {
      name: 'exercise';
      session: SessionState;
      exercise: PlayableExercise;
      /** File indices in the order shown (D33). */
      order: number[];
      checked: Checked | null;
    }
  | { name: 'complete'; result: SessionResult; moment: MomentResult }
  | { name: 'failed' };

export type PlayerOptions = { random?: Random; moments?: Moments };

/** The lesson as the session plays it: Step 1 keeps the exercise types it can show. */
export function playableLesson({ lesson }: LessonEntry): SessionLesson {
  const exercises = lesson.exercises.filter(isPlayable);
  if (exercises.length < lesson.exercises.length) {
    log.info(`${lesson.id}: skipping exercise types that arrive in Step 3`);
  }
  return { ...lesson, exercises };
}

function exerciseStage(session: SessionState, random: Random): PlayerStage {
  const exercise = currentExercise(session);
  if (!exercise || !isPlayable(exercise)) return { name: 'failed' };
  return {
    name: 'exercise',
    session,
    exercise,
    order: displayOrder(exercise, random),
    checked: null,
  };
}

export function useLessonPlayer(entry: LessonEntry, options: PlayerOptions = {}) {
  const random = options.random ?? Math.random;
  const moments = options.moments ?? appMoments;
  const [stage, setStage] = useState<PlayerStage>({ name: 'intro' });
  // Handlers read the latest stage from here, so a quick double tap can't act twice (or save twice).
  const current = useRef<PlayerStage>(stage);
  const update = (next: PlayerStage) => {
    current.current = next;
    setStage(next);
  };

  const begin = () => {
    if (current.current.name !== 'intro') return;
    const started = start(playableLesson(entry), now().toISOString());
    update(started.ok ? exerciseStage(started.value, random) : { name: 'failed' });
  };

  /** Check: `chosen` is a lesson-file index. */
  const check = (chosen: number) => {
    const s = current.current;
    if (s.name !== 'exercise' || s.checked) return;
    const r = answer(s.session, responseFor(s.exercise, chosen));
    if (!r.ok) return;
    const moment = r.value.feedback.correct ? moments.correct() : moments.wrong();
    update({
      ...s,
      session: r.value.state,
      checked: { feedback: r.value.feedback, moment, chosen },
    });
  };

  /** Continue after feedback: the next exercise, or the end, which saves the one result. */
  const proceed = () => {
    const s = current.current;
    if (s.name !== 'exercise' || !s.checked) return;
    const n = next(s.session);
    if (!n.ok) return;
    if (n.value.phase !== 'complete') return update(exerciseStage(n.value, random));
    const lesson = entry.lesson;
    // D9, D63: only this user's lessons count; one kept from another account doesn't.
    const isRepeat = visibleTo(useProgress.getState().results, useAccount.getState().userId).some(
      (r) => r.courseId === lesson.course && r.lessonId === lesson.id,
    );
    const done = finish(n.value, {
      finishedAt: now().toISOString(),
      clientResultId: newId(),
      timeZone: deviceTimeZone(),
      isRepeat,
    });
    if (!done.ok) {
      log.warn(`Finishing the lesson failed: ${done.error.kind}`);
      return update({ name: 'failed' });
    }
    useProgress.getState().addResult(done.value);
    update({
      name: 'complete',
      result: done.value,
      moment: moments.lessonComplete(done.value.estMinutes),
    });
  };

  return {
    stage,
    start: begin,
    check,
    proceed,
    select: () => moments.select(),
    progress: stage.name === 'exercise' ? progress(stage.session) : null,
  };
}
