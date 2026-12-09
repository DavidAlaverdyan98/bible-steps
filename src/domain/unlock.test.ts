import { highestUnlockedId, lessonStates, nextLessonId } from './unlock.ts';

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
