import { useRef, useState } from 'react';

import type { Completion } from '@/domain/completion.ts';
import { goalFor, goalMet } from '@/domain/dailyGoal.ts';
import type { Response } from '@/domain/grading.ts';
import {
  answer,
  currentExercise,
  finish,
  finishPractice,
  next,
  progress,
  start,
  type Feedback,
  type SessionState,
} from '@/domain/lessonSession.ts';
import { visibleTo } from '@/domain/ownership.ts';
import { previewResult } from '@/domain/preview.ts';
import { displayOrder, type Random } from '@/domain/shuffle.ts';
import type { Exercise, SessionLesson, SessionResult } from '@/domain/types.ts';
import { deviceTimeZone, now } from '@/lib/clock';
import { newId } from '@/lib/ids';
import { log } from '@/lib/log';
import { moments as appMoments, type MomentResult, type Moments } from '@/lib/moments';
import { useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { minutesOn, streakOn } from '@/state/selectors';
import { useServer } from '@/state/server';
import { useSettings } from '@/state/settings';

import { useCourseChoice } from '@/state/course';
import { useRoadReveal } from '../home/useRoadReveal';
import { completionFor } from '../milestones/completion';

/* One lesson from Intro to Complete (R8, R15, R16, D26), or one Practice session (R19, D8): no
   Intro, no repeats, and a `practice` result. The session lives only in this hook's state: leaving
   the screen drops it, so nothing is saved (D31). */

export type Checked = { feedback: Feedback; moment: MomentResult };

export type PlayerStage =
  | { name: 'intro' }
  | {
      name: 'exercise';
      session: SessionState;
      exercise: Exercise;
      /** File indices in the order shown (D33): options, right-hand items or events. */
      order: number[];
      checked: Checked | null;
    }
  | {
      name: 'complete';
      result: SessionResult;
      moment: MomentResult;
      /** Today's minutes and streak just before this session, so S09 can animate the change. */
      fromMinutes: number;
      fromStreak: number;
      /** S16: the level or course this lesson just completed (D67). */
      completion: Completion | null;
    }
  | { name: 'milestone'; result: SessionResult; completion: Completion; moment: MomentResult }
  | { name: 'failed' };

export type PlayerOptions = {
  random?: Random;
  moments?: Moments;
  /** A Practice session, saved under this course (D64); it starts at once. */
  practice?: { courseId: string };
  /**
   * D95: a locked lesson opened with "Show all levels" on (development builds): finishing it saves
   * nothing, so no progress, minutes, streak, Practice items, challenge points or sync.
   */
  testMode?: boolean;
};

function exerciseStage(session: SessionState, random: Random): PlayerStage {
  const exercise = currentExercise(session);
  if (!exercise) return { name: 'failed' };
  return {
    name: 'exercise',
    session,
    exercise,
    order: displayOrder(exercise, random),
    checked: null,
  };
}

function startStage(lesson: SessionLesson, practice: boolean, random: Random): PlayerStage {
  const started = start(lesson, now().toISOString(), practice ? { maxRepeats: 0 } : {});
  return started.ok ? exerciseStage(started.value, random) : { name: 'failed' };
}

export function useLessonPlayer(entry: { lesson: SessionLesson }, options: PlayerOptions = {}) {
  const random = options.random ?? Math.random;
  const moments = options.moments ?? appMoments;
  const practice = options.practice;
  const testMode = options.testMode ?? false;
  const [stage, setStage] = useState<PlayerStage>(() =>
    practice ? startStage(entry.lesson, true, random) : { name: 'intro' },
  );
  // Handlers read the latest stage from here, so a quick double tap can't act twice (or save twice).
  const current = useRef<PlayerStage>(stage);
  const update = (next: PlayerStage) => {
    current.current = next;
    setStage(next);
  };

  const begin = () => {
    if (current.current.name !== 'intro') return;
    update(startStage(entry.lesson, false, random));
  };

  /** Check: the answer in lesson-file indices (D33). */
  const check = (response: Response) => {
    const s = current.current;
    if (s.name !== 'exercise' || s.checked) return;
    const r = answer(s.session, response);
    if (!r.ok) return;
    const moment = r.value.feedback.correct ? moments.correct() : moments.wrong();
    update({
      ...s,
      session: r.value.state,
      checked: { feedback: r.value.feedback, moment },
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
    const input = {
      finishedAt: now().toISOString(),
      clientResultId: newId(),
      timeZone: deviceTimeZone(),
    };
    // D9, D63: only this user's lessons count; one kept from another account doesn't.
    const isRepeat = () =>
      visibleTo(useProgress.getState().results, useAccount.getState().userId).some(
        (r) => r.courseId === lesson.course && r.lessonId === lesson.id,
      );
    const done = practice
      ? finishPractice(n.value, { ...input, courseId: practice.courseId })
      : finish(n.value, { ...input, isRepeat: isRepeat() });
    if (!done.ok) {
      log.warn(`Finishing the lesson failed: ${done.error.kind}`);
      return update({ name: 'failed' });
    }
    if (testMode) {
      // D95: nothing is saved, so nothing changes: no level reveal, no milestone, no sync.
      const { snapshot } = useServer.getState();
      const before = visibleTo(useProgress.getState().results, useAccount.getState().userId);
      const day = done.value.localDate;
      return update({
        name: 'complete',
        result: done.value,
        moment: moments.lessonComplete(0, false),
        fromMinutes: minutesOn(before, snapshot, day),
        fromStreak: streakOn(before, snapshot, day).current,
        completion: null,
      });
    }
    // Read before the result is saved: only a first finish completes a level (D67), and S09 needs
    // the before-state to animate the ring, flip the streak and pick one celebration moment (D73).
    const completion = practice ? null : completionFor(lesson);
    const userId = useAccount.getState().userId;
    const { snapshot, lastSyncAt } = useServer.getState();
    const day = previewResult(done.value, snapshot, lastSyncAt).localDate;
    const preview = () =>
      visibleTo(useProgress.getState().results, userId).map((r) =>
        previewResult(r, snapshot, lastSyncAt),
      );
    const goalToday = goalFor(useSettings.getState().goalHistory, day);
    const beforeResults = preview();
    const fromMinutes = minutesOn(beforeResults, snapshot, day);
    const fromStreak = streakOn(beforeResults, snapshot, day).current;
    const goalMetBefore = goalMet(fromMinutes, goalToday);

    if (completion?.kind === 'level' && completion.nextLevel !== null) {
      // Keep the completed course in view even if the daily suggestion changes (R9).
      useCourseChoice.getState().choose(lesson.course);
      useRoadReveal.setState({ pending: { courseId: lesson.course, level: completion.level } });
    }
    useProgress.getState().addResult(done.value);

    const afterResults = preview();
    const afterMinutes = minutesOn(afterResults, snapshot, day);
    const afterStreak = streakOn(afterResults, snapshot, day).current;
    const goalMetAfter = goalMet(afterMinutes, goalToday);
    // D71, D73: one sound per screen; priority on S09 is streak > goal met > lesson complete.
    const moment =
      afterStreak > fromStreak
        ? moments.streakExtended()
        : !goalMetBefore && goalMetAfter
          ? moments.goalMet()
          : moments.lessonComplete(done.value.estMinutes, Boolean(practice));
    update({
      name: 'complete',
      result: done.value,
      moment,
      fromMinutes,
      fromStreak,
      completion,
    });
  };

  /** Continue on Complete: S16 when a level or the course was just completed; false if none. */
  const toMilestone = (): boolean => {
    const s = current.current;
    if (s.name !== 'complete' || !s.completion) return false;
    const moment =
      s.completion.kind === 'course'
        ? moments.courseComplete()
        : s.completion.kind === 'person'
          ? moments.personComplete()
          : moments.levelComplete();
    update({ name: 'milestone', result: s.result, completion: s.completion, moment });
    return true;
  };

  return {
    stage,
    start: begin,
    check,
    proceed,
    toMilestone,
    select: moments.select,
    mismatch: () => moments.mismatch(),
    progress: stage.name === 'exercise' ? progress(stage.session) : null,
  };
}
