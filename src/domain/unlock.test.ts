import * as fc from 'fast-check';

import {
  courseLessonStates,
  highestUnlockedId,
  lessonStates,
  levelLessonStates,
  nextLessonId,
} from './unlock.ts';

const ids = ['l1', 'l2', 'l3', 'l4'];

describe('unlocks', () => {
  it('R4: a new user has the first lesson current and the rest locked', () => {
    expect(lessonStates(ids, [])).toEqual([
      { id: 'l1', state: 'current' },
      { id: 'l2', state: 'locked' },
      { id: 'l3', state: 'locked' },
      { id: 'l4', state: 'locked' },
    ]);
    expect(nextLessonId(ids, [])).toBe('l1');
  });

  it('D16: finishing lesson N unlocks N+1', () => {
    expect(lessonStates(ids, ['l1', 'l2']).map((s) => s.state)).toEqual([
      'done',
      'done',
      'current',
      'locked',
    ]);
    expect(nextLessonId(ids, ['l1', 'l2'])).toBe('l3');
  });

  it('D16: the order passed in already runs across levels', () => {
    const twoLevels = ['a-1-01', 'a-1-02', 'a-2-01'];
    expect(nextLessonId(twoLevels, ['a-1-01', 'a-1-02'])).toBe('a-2-01');
  });

  it('D9: repeating a done lesson changes nothing', () => {
    expect(lessonStates(ids, ['l1', 'l1', 'l1']).map((s) => s.state)).toEqual([
      'done',
      'current',
      'locked',
      'locked',
    ]);
  });

  it('D41: a lesson added before the highest finished one is unlocked and comes next', () => {
    expect(lessonStates(ids, ['l1', 'l3']).map((s) => s.state)).toEqual([
      'done',
      'current',
      'done',
      'current',
    ]);
    expect(nextLessonId(ids, ['l1', 'l3'])).toBe('l2');
  });

  it('R4: every lesson done: nothing next; unknown ids are ignored', () => {
    expect(nextLessonId(ids, ['l1', 'l2', 'l3', 'l4', 'old'])).toBeNull();
    expect(lessonStates([], ['x'])).toEqual([]);
  });

  it('D16: the enrollment points at the highest unlocked lesson, even past a gap (D41)', () => {
    expect(highestUnlockedId(ids, [])).toBe('l1');
    expect(highestUnlockedId(ids, ['l1'])).toBe('l2');
    expect(highestUnlockedId(ids, ['l1', 'l3'])).toBe('l4');
    expect(nextLessonId(ids, ['l1', 'l3'])).toBe('l2');
    expect(highestUnlockedId(ids, ['l1', 'l2', 'l3', 'l4'])).toBe('l4');
    expect(highestUnlockedId([], [])).toBeNull();
  });
});

describe('People of the Bible (D98)', () => {
  const lessons = [
    { id: 'pp-1-01', level: 1 },
    { id: 'pp-1-02', level: 1 },
    { id: 'pp-1-03', level: 1 },
    { id: 'pp-2-01', level: 2 },
    { id: 'pp-2-02', level: 2 },
  ];
  const states = (done: string[]) => levelLessonStates(lessons, done).map((s) => s.state);

  it("D98: every person's first lesson is open, the rest wait for the one before", () => {
    expect(states([])).toEqual(['current', 'locked', 'locked', 'current', 'locked']);
  });

  it('D98: the next lesson opens once the one before it is done; people never lock each other', () => {
    expect(states(['pp-1-01'])).toEqual(['done', 'current', 'locked', 'current', 'locked']);
    expect(states(['pp-2-01', 'pp-2-02'])).toEqual(['current', 'locked', 'locked', 'done', 'done']);
  });

  it('D98: a lesson added later to a finished person is next', () => {
    const later = [...lessons.slice(0, 3), { id: 'pp-1-04', level: 1 }, ...lessons.slice(3)];
    const s = levelLessonStates(later, ['pp-1-01', 'pp-1-02', 'pp-1-03']).map((x) => x.state);
    expect(s.slice(0, 4)).toEqual(['done', 'done', 'done', 'current']);
  });

  it('D98, property: a lesson is open only if it is first in its person or follows a done one', () => {
    fc.assert(
      fc.property(fc.subarray(lessons.map((l) => l.id)), (done) => {
        levelLessonStates(lessons, done).forEach((s, i) => {
          const before = lessons[i - 1];
          const first = !before || before.level !== lessons[i]?.level;
          if (s.state === 'current') expect(first || done.includes(before.id)).toBe(true);
          if (s.state === 'locked') expect(first).toBe(false);
        });
      }),
    );
  });

  it('D41, D98: other courses keep the in-order rule; only bible-people opens per person', () => {
    const sb = [
      { id: 'sb-1-01', level: 1 },
      { id: 'sb-1-02', level: 1 },
      { id: 'sb-2-01', level: 2 },
    ];
    expect(courseLessonStates('simple-bible', sb, [])).toEqual(
      lessonStates(['sb-1-01', 'sb-1-02', 'sb-2-01'], []),
    );
    expect(courseLessonStates('simple-bible', sb, []).map((s) => s.state)).toEqual([
      'current',
      'locked',
      'locked',
    ]);
    expect(courseLessonStates('bible-people', lessons, []).map((s) => s.state)).toEqual(states([]));
  });
});
