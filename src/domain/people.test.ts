import * as fc from 'fast-check';

import { isLessonOpen, knownPaths, lessonOpenness, personLessonStates } from './people.ts';
import { lessonStates } from './unlock.ts';

const path = ['sb-3-01', 'db-5-01', 'sb-3-02'];

describe('a person path (D96)', () => {
  it('D96: the first lesson of a person is always open', () => {
    expect(personLessonStates(path, [])).toEqual([
      { id: 'sb-3-01', state: 'current' },
      { id: 'db-5-01', state: 'locked' },
      { id: 'sb-3-02', state: 'locked' },
    ]);
  });

  it('D96: the next lesson opens once the one before it is done', () => {
    expect(personLessonStates(path, ['sb-3-01']).map((s) => s.state)).toEqual([
      'done',
      'current',
      'locked',
    ]);
  });

  it('D96: a lesson is done everywhere at once, also when it was done in its course', () => {
    // db-5-01 was finished on the Deeper Bible road: it is done here and opens sb-3-02.
    expect(personLessonStates(path, ['db-5-01']).map((s) => s.state)).toEqual([
      'current',
      'done',
      'current',
    ]);
  });

  it('D96, R23: only lessons known here count; the chain closes over the gaps', () => {
    const known = new Set(['sb-3-01', 'sb-3-02']);
    const [noah] = knownPaths([{ personId: 'noah', lessonIds: path }], (id) => known.has(id));
    expect(noah?.lessonIds).toEqual(['sb-3-01', 'sb-3-02']);
    expect(personLessonStates(noah?.lessonIds ?? [], ['sb-3-01'])[1]?.state).toBe('current');
  });

  it('D96: a person with no known lesson is dropped', () => {
    expect(knownPaths([{ personId: 'noah', lessonIds: path }], () => false)).toEqual([]);
  });
});

describe('is a lesson open (D96)', () => {
  const simple = ['sb-1-01', 'sb-1-02', 'sb-25-01', 'sb-25-02'];
  const david = { personId: 'david', lessonIds: ['sb-25-01', 'sb-25-02', 'db-18-02'] };

  it('D96: open in its course or in at least one person list', () => {
    const course = { orderedIds: simple, mark: null };
    expect(lessonOpenness('sb-1-01', course, [david], [])).toEqual({
      inCourse: true,
      inPerson: false,
    });
    expect(lessonOpenness('sb-25-01', course, [david], [])).toEqual({
      inCourse: false,
      inPerson: true,
    });
    expect(isLessonOpen('sb-25-02', course, [david], [])).toBe(false);
    expect(isLessonOpen('sb-25-02', course, [david], ['sb-25-01'])).toBe(true);
  });

  it('D96: a lesson in two people is open if either opens it', () => {
    const other = { personId: 'jonathan', lessonIds: ['sb-25-02'] };
    expect(isLessonOpen('sb-25-02', { orderedIds: simple, mark: null }, [david, other], [])).toBe(
      true,
    );
  });

  it('D96: the course mark keeps lessons open', () => {
    expect(isLessonOpen('sb-25-01', { orderedIds: simple, mark: 'sb-25-01' }, [], [])).toBe(true);
  });

  it('D96: finishing person lessons never opens a lesson of the course road', () => {
    const order = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    fc.assert(
      fc.property(
        fc.subarray(order),
        fc.array(fc.subarray(order, { minLength: 1 }), { maxLength: 3 }),
        (courseDone, personLists) => {
          const people = personLists.map((ids, i) => ({ personId: `p${i}`, lessonIds: ids }));
          // Finish every lesson the people open, as long as one opens.
          const done = new Set(courseDone);
          for (let changed = true; changed;) {
            changed = false;
            for (const p of people) {
              for (const s of personLessonStates(p.lessonIds, done)) {
                if (s.state === 'current') {
                  done.add(s.id);
                  changed = true;
                }
              }
            }
          }
          // The road's open, not-done lessons are exactly those of the course progress alone,
          // except where a person lesson filled the gap before them.
          const road = lessonStates(order, done);
          const front = order.findIndex((id) => !done.has(id));
          road.forEach((s, i) => {
            if (s.state === 'current') expect(i).toBe(front);
          });
        },
      ),
    );
  });
});
