import * as fc from 'fast-check';

import { correctResponse, type Response } from './grading.ts';
import {
  answer,
  currentExercise,
  finish,
  finishPractice,
  next,
  progress,
  start,
  type SessionState,
} from './lessonSession.ts';
import type { Exercise, SessionLesson } from './types.ts';

function tfExercise(n: number): Exercise {
  return {
    id: `x-1-01-e${n}`,
    type: 'true_false',
    statement: `Fake ${n}`,
    answer: true,
    explain: `Why ${n}`,
  };
}

function lesson(count = 3): SessionLesson {
  return {
    id: 'x-1-01',
    course: 'fake-course',
    lang: 'en',
    estMinutes: 4,
    exercises: Array.from({ length: count }, (_, i) => tfExercise(i + 1)),
  };
}

const RIGHT: Response = { type: 'true_false', value: true };
const WRONG: Response = { type: 'true_false', value: false };
const finishInput = {
  finishedAt: '2027-01-11T21:30:00Z',
  clientResultId: '3b2c7a8e-0000-4000-8000-000000000001',
  timeZone: 'Asia/Yerevan',
  isRepeat: false,
};

function started(count = 3): SessionState {
  const r = start(lesson(count), '2027-01-11T21:26:00Z');
  if (!r.ok) throw new Error('start failed');
  return r.value;
}

/** Answers the current exercise and continues; returns the new state and feedback. */
function step(state: SessionState, response: Response) {
  const a = answer(state, response);
  if (!a.ok) throw new Error(JSON.stringify(a.error));
  const n = next(a.value.state);
  if (!n.ok) throw new Error(JSON.stringify(n.error));
  return { state: n.value, feedback: a.value.feedback };
}

describe('lesson session', () => {
  it('R15: a right answer gives "correct" feedback and moves on', () => {
    const s = started();
    const a = answer(s, RIGHT);
    expect(a.ok && a.value.feedback).toEqual({
      exerciseId: 'x-1-01-e1',
      correct: true,
      correctResponse: RIGHT,
      explain: 'Why 1',
      willRepeat: false,
      rightInARow: 1,
    });
  });

  it('R16: a wrong answer shows the right answer and the explanation, and comes back at the end', () => {
    let s = started(3);
    const first = step(s, WRONG);
    expect(first.feedback).toMatchObject({
      correct: false,
      correctResponse: RIGHT,
      explain: 'Why 1',
      willRepeat: true,
    });
    s = first.state;
    expect(progress(s)).toEqual({ done: 1, total: 4 });
    s = step(s, RIGHT).state; // e2
    s = step(s, RIGHT).state; // e3
    expect(currentExercise(s)?.id).toBe('x-1-01-e1'); // back at the end
  });

  it('D26: wrong again comes back once more, then never again', () => {
    let s = started(1);
    let r = step(s, WRONG);
    expect(r.feedback.willRepeat).toBe(true);
    r = step(r.state, WRONG);
    expect(r.feedback.willRepeat).toBe(true);
    r = step(r.state, WRONG);
    expect(r.feedback.willRepeat).toBe(false);
    s = r.state;
    expect(s.phase).toBe('complete');
    const result = finish(s, finishInput);
    expect(result.ok && result.value).toMatchObject({
      mistakes: 3,
      exerciseCount: 1,
      wrongExerciseIds: ['x-1-01-e1'],
    });
  });

  it('D42: progress counts checked answers; each repeat grows the total', () => {
    let s = started(2);
    expect(progress(s)).toEqual({ done: 0, total: 2 });
    s = step(s, WRONG).state;
    expect(progress(s)).toEqual({ done: 1, total: 3 });
    s = step(s, RIGHT).state;
    s = step(s, RIGHT).state;
    expect(progress(s)).toEqual({ done: 3, total: 3 });
  });

  it('D38: counts right answers in a row, reset by a wrong one', () => {
    let s = started(4);
    expect(step(s, RIGHT).feedback.rightInARow).toBe(1);
    s = step(s, RIGHT).state;
    const second = step(s, RIGHT);
    expect(second.feedback.rightInARow).toBe(2);
    expect(step(second.state, WRONG).feedback.rightInARow).toBe(0);
  });

  it('R8, D2: finish builds one SessionResult with the local date and minutes', () => {
    let s = started(2);
    s = step(s, WRONG).state;
    s = step(s, RIGHT).state;
    s = step(s, RIGHT).state;
    expect(finish(s, finishInput)).toEqual({
      ok: true,
      value: {
        clientResultId: finishInput.clientResultId,
        kind: 'lesson',
        courseId: 'fake-course',
        lessonId: 'x-1-01',
        lang: 'en',
        startedAt: '2027-01-11T21:26:00Z',
        finishedAt: '2027-01-11T21:30:00Z',
        timeZone: 'Asia/Yerevan',
        localDate: '2027-01-12', // already the next day in Yerevan
        estMinutes: 4,
        exerciseCount: 2,
        mistakes: 1,
        wrongExerciseIds: ['x-1-01-e1'],
        isRepeat: false,
        sync: 'local',
      },
    });
  });

  it('D9: the caller says whether the lesson is a repeat', () => {
    let s = started(1);
    s = step(s, RIGHT).state;
    const r = finish(s, { ...finishInput, isRepeat: true });
    expect(r.ok && r.value.isRepeat).toBe(true);
  });

  describe('typed errors for calls in the wrong state', () => {
    it('answer twice without next', () => {
      const a = answer(started(), RIGHT);
      if (!a.ok) throw new Error('unexpected');
      expect(answer(a.value.state, RIGHT)).toEqual({
        ok: false,
        error: { kind: 'wrong-phase', action: 'answer', phase: 'feedback' },
      });
    });

    it('next before answering', () => {
      expect(next(started())).toEqual({
        ok: false,
        error: { kind: 'wrong-phase', action: 'next', phase: 'answering' },
      });
    });

    it('finish before the end', () => {
      expect(finish(started(), finishInput)).toEqual({
        ok: false,
        error: { kind: 'wrong-phase', action: 'finish', phase: 'answering' },
      });
    });

    it('answer after the end', () => {
      const s = step(started(1), RIGHT).state;
      expect(answer(s, RIGHT)).toEqual({
        ok: false,
        error: { kind: 'wrong-phase', action: 'answer', phase: 'complete' },
      });
      expect(currentExercise(s)).toBeNull();
    });

    it('an unknown time zone or a bad time is an error, not a crash', () => {
      const s = step(started(1), RIGHT).state;
      expect(finish(s, { ...finishInput, timeZone: 'Not/AZone' })).toEqual({
        ok: false,
        error: { kind: 'bad-time', finishedAt: finishInput.finishedAt, timeZone: 'Not/AZone' },
      });
      expect(finish(s, { ...finishInput, finishedAt: 'not a time' }).ok).toBe(false);
    });

    it('a lesson without exercises cannot start', () => {
      expect(start(lesson(0), '2027-01-11T21:26:00Z')).toEqual({
        ok: false,
        error: { kind: 'empty-lesson' },
      });
    });
  });

  it('R16, D26: property: ends within 3 × exercises answers; mistakes = wrong answers given', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 8 }),
        fc.array(fc.boolean(), { maxLength: 30 }),
        (count, rights) => {
          let s = started(count);
          let answers = 0;
          let wrong = 0;
          while (s.phase !== 'complete') {
            const ex = currentExercise(s);
            if (!ex) throw new Error('no exercise');
            const right = rights[answers % Math.max(1, rights.length)] ?? false;
            if (!right) wrong++;
            s = step(s, right ? correctResponse(ex) : WRONG).state;
            answers++;
            expect(answers).toBeLessThanOrEqual(3 * count);
          }
          const r = finish(s, finishInput);
          expect(r.ok && r.value.mistakes).toBe(wrong);
          expect(r.ok && r.value.exerciseCount).toBe(count);
          expect(progress(s)).toEqual({ done: answers, total: answers });
        },
      ),
    );
  });
});

describe('Practice session', () => {
  function practice(count: number): SessionState {
    const r = start(lesson(count), '2027-01-11T21:26:00Z', { maxRepeats: 0 });
    if (!r.ok) throw new Error('start failed');
    return r.value;
  }
  const practiceInput = {
    finishedAt: '2027-01-11T21:30:00Z',
    clientResultId: '3b2c7a8e-0000-4000-8000-000000000002',
    timeZone: 'Asia/Yerevan',
    courseId: 'fake-course',
  };

  it('R19: in Practice a wrong item is not asked again at the end', () => {
    let s = practice(2);
    const first = step(s, WRONG);
    expect(first.feedback.willRepeat).toBe(false);
    s = step(first.state, RIGHT).state;
    expect(s.phase).toBe('complete');
    expect(progress(s)).toEqual({ done: 2, total: 2 });
  });

  it('R17, D8: the result has one answer per item and minutes = items ÷ 3, rounded up', () => {
    let s = practice(4);
    s = step(s, RIGHT).state;
    s = step(s, WRONG).state;
    s = step(s, RIGHT).state;
    s = step(s, RIGHT).state;
    const r = finishPractice(s, practiceInput);
    expect(r).toEqual({
      ok: true,
      value: {
        clientResultId: practiceInput.clientResultId,
        kind: 'practice',
        courseId: 'fake-course',
        lessonId: null,
        lang: 'en',
        startedAt: '2027-01-11T21:26:00Z',
        finishedAt: practiceInput.finishedAt,
        timeZone: 'Asia/Yerevan',
        localDate: '2027-01-12',
        estMinutes: 2,
        exerciseCount: 4,
        mistakes: 1,
        wrongExerciseIds: ['x-1-01-e2'],
        isRepeat: false,
        practiceAnswers: [
          { exerciseId: 'x-1-01-e1', correct: true },
          { exerciseId: 'x-1-01-e2', correct: false },
          { exerciseId: 'x-1-01-e3', correct: true },
          { exerciseId: 'x-1-01-e4', correct: true },
        ],
        sync: 'local',
      },
    });
  });

  it('R19: an unfinished Practice session saves nothing', () => {
    expect(finishPractice(practice(2), practiceInput)).toEqual({
      ok: false,
      error: { kind: 'wrong-phase', action: 'finish', phase: 'answering' },
    });
  });
});
