import * as fc from 'fast-check';

import { lessonStates, markIndex, nextLessonId, nextMark } from './unlock.ts';

const ids = ['l1', 'l2', 'l3', 'l4'];
const states = (done: string[], mark: string | null = null, order = ids) =>
  lessonStates(order, done, mark).map((s) => s.state);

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

  it('D96: a lesson opens when every lesson before it in the course is done', () => {
    expect(states(['l1', 'l2'])).toEqual(['done', 'done', 'current', 'locked']);
    expect(nextLessonId(ids, ['l1', 'l2'])).toBe('l3');
  });

  it('D16: the order passed in already runs across levels', () => {
    const twoLevels = ['a-1-01', 'a-1-02', 'a-2-01'];
    expect(nextLessonId(twoLevels, ['a-1-01', 'a-1-02'])).toBe('a-2-01');
  });

  it('D9: repeating a done lesson changes nothing', () => {
    expect(states(['l1', 'l1', 'l1'])).toEqual(['done', 'current', 'locked', 'locked']);
  });

  it('D96: a lesson done further ahead shows as done and opens nothing after it', () => {
    // l3 was finished from a person's page; l2 is not done, so l4 stays locked.
    expect(states(['l1', 'l3'])).toEqual(['done', 'current', 'done', 'locked']);
    expect(nextLessonId(ids, ['l1', 'l3'])).toBe('l2');
    // The road goes on from the first lesson not done, and passes the done one.
    expect(states(['l1', 'l2', 'l3'])).toEqual(['done', 'done', 'done', 'current']);
  });

  it('R4: every lesson done: nothing next; unknown ids are ignored', () => {
    expect(nextLessonId(ids, ['l1', 'l2', 'l3', 'l4', 'old'])).toBeNull();
    expect(lessonStates([], ['x'])).toEqual([]);
  });
});

describe('the "kept open up to" mark (D96)', () => {
  it('D96: every lesson up to the mark stays open', () => {
    expect(states([], 'l3')).toEqual(['current', 'current', 'current', 'locked']);
    expect(nextLessonId(ids, [], 'l3')).toBe('l1');
  });

  it('D96 (D41 case): a lesson inserted before the mark is open and offered next', () => {
    // Before the update: l1, l2 done, mark l3. The update inserts "new" between l1 and l2.
    const updated = ['l1', 'new', 'l2', 'l3', 'l4'];
    expect(states(['l1', 'l2'], 'l3', updated)).toEqual([
      'done',
      'current',
      'done',
      'current',
      'locked',
    ]);
    expect(nextLessonId(updated, ['l1', 'l2'], 'l3')).toBe('new');
  });

  it('D96: an unknown mark (a lesson removed from the course) counts for nothing', () => {
    expect(markIndex(ids, new Set(), 'gone')).toBe(-1);
    expect(states(['l1'], 'gone')).toEqual(['done', 'current', 'locked', 'locked']);
  });

  it('D96, D94: a mark from the 50 replaced lessons does not open new lessons', () => {
    const sb = ['sb-1-01', 'sb-1-02', 'sb-1-03', 'sb-1-04'];
    // Old progress was retired (sb-1-0x.old): the new sb-1-01 is not done.
    const retired = ['sb-1-01.old', 'sb-1-02.old'];
    expect(markIndex(sb, new Set(retired), 'sb-1-03')).toBe(-1);
    expect(states(retired, 'sb-1-03', sb)).toEqual(['current', 'locked', 'locked', 'locked']);
    // Once the lesson before it is done again, the same mark counts (it is also the front).
    expect(markIndex(sb, new Set(['sb-1-01', 'sb-1-02']), 'sb-1-03')).toBe(2);
    // A mark on the first lesson is harmless.
    expect(markIndex(sb, new Set(), 'sb-1-01')).toBe(0);
  });

  it('D96: a mark outside the replaced lessons counts even if the lesson before it is not done', () => {
    const later = ['sb-4-01', 'sb-4-02', 'sb-4-03'];
    expect(markIndex(later, new Set(), 'sb-4-03')).toBe(2);
  });
});

describe('the next mark (D16, D96)', () => {
  it('D96: the mark is the first lesson not done, or the last when all are done', () => {
    expect(nextMark(ids, [])).toBe('l1');
    expect(nextMark(ids, ['l1'])).toBe('l2');
    expect(nextMark(ids, ['l1', 'l2', 'l3', 'l4'])).toBe('l4');
    expect(nextMark([], [])).toBeNull();
  });

  it('D96: a lesson done from a person page never moves the mark past a lesson not done', () => {
    expect(nextMark(ids, ['l1', 'l3', 'l4'])).toBe('l2');
    expect(nextMark(ids, ['l3'], 'l1')).toBe('l1');
  });

  it('D96: the mark never moves back', () => {
    expect(nextMark(ids, ['l1'], 'l4')).toBe('l4');
    // After an insertion before it, the mark keeps its lesson.
    expect(nextMark(['l1', 'new', 'l2', 'l3'], ['l1', 'l2'], 'l3')).toBe('l3');
  });

  it('D96, D94: an old mark from the replaced lessons is dropped for the front', () => {
    expect(nextMark(['sb-1-01', 'sb-1-02', 'sb-1-03'], ['sb-1-01.old'], 'sb-1-03')).toBe('sb-1-01');
  });

  it('D96: a lesson is open exactly when it is done, before the front, or at or before the mark', () => {
    const order = ['a', 'b', 'c', 'd', 'e', 'f'];
    fc.assert(
      fc.property(
        fc.subarray(order),
        fc.option(fc.constantFrom(...order), { nil: null }),
        (done, mark) => {
          const result = lessonStates(order, done, mark);
          const front = order.findIndex((id) => !done.includes(id));
          const markAt = mark === null ? -1 : order.indexOf(mark);
          result.forEach((s, i) => {
            const open = done.includes(s.id) || front === -1 || i <= front || i <= markAt;
            expect(s.state === 'locked').toBe(!open);
            expect(s.state === 'done').toBe(done.includes(s.id));
          });
          // The next mark is never before the old one or the front, and never past a lesson
          // not done that is beyond both.
          const next = nextMark(order, done, mark);
          const nextAt = next === null ? -1 : order.indexOf(next);
          expect(nextAt).toBeGreaterThanOrEqual(markAt);
          expect(nextAt).toBe(Math.max(markAt, front === -1 ? order.length - 1 : front));
        },
      ),
    );
  });
});
