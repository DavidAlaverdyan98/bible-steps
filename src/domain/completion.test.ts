import * as fc from 'fast-check';

import { completionAfter, type CompletionInput } from './completion.ts';

const lessons = [
  { id: 'sb-1-01', level: 1 },
  { id: 'sb-1-02', level: 1 },
  { id: 'sb-2-01', level: 2 },
  { id: 'sb-2-02', level: 2 },
];
const input = (o: Partial<CompletionInput>): CompletionInput => ({
  lessonId: 'sb-1-02',
  lessons,
  courseLevels: [1, 2],
  doneBefore: ['sb-1-01'],
  ...o,
});

describe('completionAfter', () => {
  it('S16, D67: the last lesson of a level completes it and names the next level', () => {
    expect(completionAfter(input({}))).toEqual({ kind: 'level', level: 1, nextLevel: 2 });
  });

  it('S16: a lesson that leaves the level open completes nothing', () => {
    expect(completionAfter(input({ lessonId: 'sb-1-01', doneBefore: [] }))).toBeNull();
  });

  it('S16: the last lesson of the last level completes the course (not also the level)', () => {
    expect(
      completionAfter(
        input({ lessonId: 'sb-2-02', doneBefore: ['sb-1-01', 'sb-1-02', 'sb-2-01'] }),
      ),
    ).toEqual({ kind: 'course' });
  });

  it('D67: shown once: a lesson already done (a repeat, or done on another phone) completes nothing', () => {
    expect(completionAfter(input({ doneBefore: ['sb-1-01', 'sb-1-02'] }))).toBeNull();
  });

  it('R22, D67: a level still to download keeps the course open; it is the next level', () => {
    const levelOneOnly = lessons.filter((l) => l.level === 1);
    expect(completionAfter(input({ lessons: levelOneOnly }))).toEqual({
      kind: 'level',
      level: 1,
      nextLevel: 2,
    });
  });

  it('S16: a course with one level is complete after its last lesson', () => {
    const one = lessons.filter((l) => l.level === 1);
    expect(completionAfter(input({ lessons: one, courseLevels: [1] }))).toEqual({ kind: 'course' });
  });

  it('S16: an unknown lesson completes nothing', () => {
    expect(completionAfter(input({ lessonId: 'xx-9-99' }))).toBeNull();
  });

  it('D67: finishing every lesson once, in order, gives each level once and the course once, last', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 4 }), { minLength: 1, maxLength: 5 }),
        (sizes) => {
          const all = sizes.flatMap((n, li) =>
            Array.from({ length: n }, (_, i) => ({ id: `sb-${li + 1}-0${i + 1}`, level: li + 1 })),
          );
          const levels = sizes.map((_, i) => i + 1);
          const seen = all.map((l, i) =>
            completionAfter({
              lessonId: l.id,
              lessons: all,
              courseLevels: levels,
              doneBefore: all.slice(0, i).map((x) => x.id),
            }),
          );
          const got = seen.filter((c) => c !== null);
          expect(got).toHaveLength(levels.length);
          expect(got.at(-1)).toEqual({ kind: 'course' });
          expect(got.slice(0, -1).map((c) => (c.kind === 'level' ? c.level : 0))).toEqual(
            levels.slice(0, -1),
          );
        },
      ),
    );
  });
});

describe('People of the Bible (D98)', () => {
  const lessons = [
    { id: 'pp-1-01', level: 1 },
    { id: 'pp-1-02', level: 1 },
    { id: 'pp-2-01', level: 2 },
  ];
  const after = (lessonId: string, doneBefore: string[]) =>
    completionAfter({
      courseId: 'bible-people',
      lessonId,
      lessons,
      courseLevels: [1, 2],
      doneBefore,
    });

  it("D98: the last lesson of a person finishes that person's story, never a level", () => {
    expect(after('pp-1-02', ['pp-1-01'])).toEqual({ kind: 'person', level: 1 });
    expect(after('pp-1-01', [])).toBeNull();
  });

  it('D98: finishing every person is still a person, not the course', () => {
    expect(after('pp-2-01', ['pp-1-01', 'pp-1-02'])).toEqual({ kind: 'person', level: 2 });
  });

  it('D98, D67: a repeat finishes nothing again', () => {
    expect(after('pp-1-02', ['pp-1-01', 'pp-1-02'])).toBeNull();
  });
});
