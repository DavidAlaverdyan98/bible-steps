import * as fc from 'fast-check';

import { PRACTICE_MAX_ITEMS, PRACTICE_MIN_ITEMS } from './config.ts';
import {
  afterLessonAnswer,
  afterPracticeAnswer,
  applyResult,
  dueItems,
  mergeReview,
  previewReview,
  practiceCourse,
  practiceItems,
  practiceMinutes,
  practiceSize,
  removedExercises,
  type ReviewItem,
  type ReviewLevel,
} from './review.ts';
import { localDate as d } from './time.ts';

const DAY = d('2027-03-10');
const item = (
  exerciseId: string,
  level: ReviewLevel,
  due: string,
  courseId = 'sb',
): ReviewItem => ({
  exerciseId,
  courseId,
  lessonId: `${courseId}-1-01`,
  level,
  dueDate: d(due),
});
const lessonWrong = { exerciseId: 'e1', courseId: 'sb', lessonId: 'sb-1-01', correct: false };

describe('review queue', () => {
  it('R16, D15: a wrong answer in a lesson adds the exercise at level 1, due tomorrow', () => {
    expect(afterLessonAnswer(undefined, lessonWrong, DAY)).toEqual({
      exerciseId: 'e1',
      courseId: 'sb',
      lessonId: 'sb-1-01',
      level: 1,
      dueDate: d('2027-03-11'),
    });
  });

  it('D15: a wrong answer in a lesson sets an item already queued back to level 1', () => {
    expect(afterLessonAnswer(item('e1', 4, '2027-03-20'), lessonWrong, DAY)).toEqual(
      item('e1', 1, '2027-03-11'),
    );
  });

  it('D15: a right answer in a lesson changes nothing', () => {
    const right = { ...lessonWrong, correct: true };
    expect(afterLessonAnswer(undefined, right, DAY)).toBeUndefined();
    const queued = item('e1', 3, '2027-03-12');
    expect(afterLessonAnswer(queued, right, DAY)).toBe(queued);
  });

  it('R17, R18: right in Practice moves up a level, due after 3, 7, 14 then 30 days', () => {
    let it1 = item('e1', 1, '2027-03-10');
    const dues: string[] = [];
    for (let i = 0; i < 4; i++) {
      it1 = afterPracticeAnswer(it1, true, DAY);
      dues.push(`${it1.level}:${it1.dueDate}`);
    }
    expect(dues).toEqual(['2:2027-03-13', '3:2027-03-17', '4:2027-03-24', '5:2027-04-09']);
  });

  it('D15: level 5 and right stays at level 5, due again in 30 days', () => {
    expect(afterPracticeAnswer(item('e1', 5, '2027-03-10'), true, DAY)).toEqual(
      item('e1', 5, '2027-04-09'),
    );
  });

  it('R17: wrong in Practice goes back to level 1, due tomorrow', () => {
    expect(afterPracticeAnswer(item('e1', 4, '2027-03-10'), false, DAY)).toEqual(
      item('e1', 1, '2027-03-11'),
    );
  });

  it('R17: the level always stays between 1 and 5', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5 }),
        fc.array(fc.boolean(), { maxLength: 20 }),
        (start, answers) => {
          let it1 = item('e1', start as ReviewLevel, '2027-03-10');
          for (const correct of answers) it1 = afterPracticeAnswer(it1, correct, DAY);
          return it1.level >= 1 && it1.level <= 5 && (answers.length === 0 || it1.dueDate > DAY);
        },
      ),
    );
  });

  it('R16: a lesson result adds each wrong exercise; a Practice result moves its items', () => {
    const queue = [item('p1', 2, '2027-03-10'), item('p2', 1, '2027-03-09')];
    const afterLesson = applyResult(queue, {
      kind: 'lesson',
      courseId: 'sb',
      lessonId: 'sb-1-01',
      localDate: DAY,
      wrongExerciseIds: ['e1', 'p1'],
    });
    expect(afterLesson).toEqual([
      item('e1', 1, '2027-03-11'),
      item('p1', 1, '2027-03-11'),
      item('p2', 1, '2027-03-09'),
    ]);
    const afterPractice = applyResult(afterLesson, {
      kind: 'practice',
      courseId: 'sb',
      lessonId: null,
      localDate: d('2027-03-11'),
      wrongExerciseIds: ['p2'],
      practiceAnswers: [
        { exerciseId: 'p1', correct: true },
        { exerciseId: 'p2', correct: false },
        // Not in the queue (removed meanwhile, D17): ignored.
        { exerciseId: 'gone', correct: true },
      ],
    });
    expect(afterPractice).toEqual([
      item('e1', 1, '2027-03-11'),
      item('p1', 2, '2027-03-14'),
      item('p2', 1, '2027-03-12'),
    ]);
  });

  it('R17, R19: a Practice answer counts once per item, and only for an item due that day', () => {
    const queue = [item('due', 1, '2027-03-10'), item('later', 1, '2027-03-11')];
    const right = (exerciseId: string) => ({ exerciseId, correct: true });
    expect(
      applyResult(queue, {
        kind: 'practice',
        courseId: 'sb',
        lessonId: null,
        localDate: DAY,
        wrongExerciseIds: [],
        practiceAnswers: [right('due'), right('due'), right('due'), right('later')],
      }),
    ).toEqual([item('due', 2, '2027-03-13'), item('later', 1, '2027-03-11')]);
  });

  it('R19, D8: due items are those due today or earlier, weakest first, then earliest due', () => {
    const queue = [
      item('a', 3, '2027-03-01'),
      item('b', 1, '2027-03-10'),
      item('c', 1, '2027-03-08'),
      item('d', 2, '2027-03-11'),
      item('e', 2, '2027-03-09'),
    ];
    expect(dueItems(queue, DAY).map((i) => i.exerciseId)).toEqual(['c', 'b', 'e', 'a']);
  });

  it('R20: every due item counts; the queue has no size limit', () => {
    const many = Array.from({ length: 500 }, (_, i) => item(`x${i}`, 1, '2027-03-01'));
    expect(dueItems(many, DAY)).toHaveLength(500);
  });

  it('D8: a session is minutes left × 3 items, at least 6 and at most 30', () => {
    expect(practiceSize(1)).toBe(PRACTICE_MIN_ITEMS);
    expect(practiceSize(2)).toBe(6);
    expect(practiceSize(4)).toBe(12);
    expect(practiceSize(10)).toBe(30);
    expect(practiceSize(20)).toBe(PRACTICE_MAX_ITEMS);
  });

  it('D8: with the goal already met, a session has 6 items', () => {
    expect(practiceSize(0)).toBe(6);
    expect(practiceSize(-3)).toBe(6);
  });

  it('D8: Practice minutes are items answered ÷ 3, rounded up', () => {
    expect(practiceMinutes(0)).toBe(0);
    expect(practiceMinutes(1)).toBe(1);
    expect(practiceMinutes(3)).toBe(1);
    expect(practiceMinutes(4)).toBe(2);
    expect(practiceMinutes(30)).toBe(10);
  });

  it('D64: a Practice session belongs to the course with the most items; ties to the first', () => {
    expect(
      practiceCourse([item('a', 1, DAY, 'x'), item('b', 1, DAY, 'y'), item('c', 1, DAY, 'y')]),
    ).toBe('y');
    expect(practiceCourse([item('a', 1, DAY, 'x'), item('b', 1, DAY, 'y')])).toBe('x');
    expect(practiceCourse([])).toBeNull();
  });

  it('D17: items of exercises no longer in the catalog are removed', () => {
    const queue = [
      item('kept', 1, DAY),
      item('gone', 1, DAY),
      { ...item('old-lesson', 1, DAY), lessonId: 'sb-9-99' },
      { ...item('not-yet-listed', 1, DAY), lessonId: 'sb-1-02' },
    ];
    const catalog = [
      { lessonId: 'sb-1-01', exerciseIds: ['kept', 'other'] },
      // Published before exercise IDs were listed: nothing is known, nothing is removed.
      { lessonId: 'sb-1-02', exerciseIds: [] },
    ];
    expect(removedExercises(queue, catalog)).toEqual(['gone', 'old-lesson']);
  });

  it('D64: the whole queue replaces the saved one; a change list updates it', () => {
    const saved = { cursor: 4, items: [item('a', 1, DAY), item('b', 2, DAY)] };
    expect(
      mergeReview(saved, { cursor: 2, full: true, items: [item('c', 1, DAY)], deleted: [] }),
    ).toEqual({ cursor: 2, items: [item('c', 1, DAY)] });
    expect(
      mergeReview(saved, {
        cursor: 7,
        full: false,
        items: [item('b', 3, '2027-03-17'), item('d', 1, DAY)],
        deleted: ['a', 'never-had'],
      }),
    ).toEqual({ cursor: 7, items: [item('b', 3, '2027-03-17'), item('d', 1, DAY)] });
    // Nothing saved yet: a change list applies to an empty queue.
    expect(mergeReview(null, { cursor: 1, full: false, items: [], deleted: ['a'] })).toEqual({
      cursor: 1,
      items: [],
    });
  });

  it('D60, D64: the phone shows the official queue plus its unsent results, oldest first', () => {
    const official = [item('a', 2, '2027-03-10')];
    const result = (
      finishedAt: string,
      sync: 'local' | 'pending' | 'accepted',
      wrong: string[],
    ) => ({
      kind: 'lesson' as const,
      courseId: 'sb',
      lessonId: 'sb-1-01',
      localDate: DAY,
      wrongExerciseIds: wrong,
      finishedAt,
      sync,
    });
    const practiceA = {
      ...result('2027-03-10T09:00:00Z', 'pending', []),
      kind: 'practice' as const,
      lessonId: null,
      practiceAnswers: [{ exerciseId: 'a', correct: true }],
    };
    expect(
      previewReview(official, [
        practiceA,
        // Already judged: the official queue has it.
        result('2027-03-10T07:00:00Z', 'accepted', ['z']),
        // Earlier than the Practice session: a goes back to level 1, due tomorrow, so the
        // Practice answer after it no longer applies (R19).
        result('2027-03-10T08:00:00Z', 'local', ['a', 'b']),
      ]),
    ).toEqual([item('a', 1, '2027-03-11'), item('b', 1, '2027-03-11')]);
    // In the other order, the Practice answer moves a up first.
    expect(
      previewReview(official, [
        { ...practiceA, finishedAt: '2027-03-10T07:30:00Z' },
        result('2027-03-10T08:00:00Z', 'local', ['b']),
      ]),
    ).toEqual([item('a', 3, '2027-03-17'), item('b', 1, '2027-03-11')]);
  });
});

describe('Practice and People of the Bible (D96)', () => {
  const DAY = '2027-03-10';
  const sb = item('a', 1, DAY, 'sb');
  const db = item('b', 1, DAY, 'db');
  const dbOther = { ...item('c', 1, DAY, 'db'), lessonId: 'db-9-01' };

  it('R20: items of courses the user has not added are left out', () => {
    expect(practiceItems([sb, db], new Set(['sb']), new Set())).toEqual([sb]);
  });

  it('D96: a mistake from a person lesson is in Practice, also in a course not added', () => {
    // db-1-01 belongs to a person; db-9-01 does not.
    expect(practiceItems([sb, db, dbOther], new Set(['sb']), new Set(['db-1-01']))).toEqual([
      sb,
      db,
    ]);
    expect(practiceItems([db], new Set(), new Set(['db-1-01']))).toEqual([db]);
  });

  it('D96: those items are due and repeated like any other', () => {
    const queue = applyResult([], {
      kind: 'lesson',
      courseId: 'db',
      lessonId: 'db-1-01',
      localDate: d(DAY),
      wrongExerciseIds: ['b'],
    });
    const due = practiceItems(dueItems(queue, d('2027-03-11')), new Set(), new Set(['db-1-01']));
    expect(due.map((i) => [i.exerciseId, i.level])).toEqual([['b', 1]]);
    const after = applyResult(queue, {
      kind: 'practice',
      courseId: 'db',
      lessonId: null,
      localDate: d('2027-03-11'),
      wrongExerciseIds: [],
      practiceAnswers: [{ exerciseId: 'b', correct: true }],
    });
    expect(after.map((i) => [i.exerciseId, i.level, i.dueDate])).toEqual([['b', 2, '2027-03-14']]);
  });
});
