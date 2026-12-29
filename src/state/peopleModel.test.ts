import type { LessonEntry } from '@/content/loader';
import type { Person } from '@/content/people';

import {
  openInSomePerson,
  peopleViews,
  phonePaths,
  type LessonLookup,
  type PeopleInput,
} from './peopleModel';

const person = (id: string, lessons: string[], order = 1): Person => ({
  id,
  order,
  name: { en: id, hy: id },
  subtitle: { en: 'A person', hy: 'Մարդ' },
  icon: id,
  lessons,
  related: [],
});

const entry = (id: string): LessonEntry =>
  ({
    lesson: { id, course: id.startsWith('db') ? 'deeper-bible' : 'simple-bible' },
  }) as LessonEntry;

/** `here` lessons are on the phone, `coming` ones are in a pack not downloaded yet. */
function input(
  people: Person[],
  {
    here = [],
    coming = [],
    done = [],
    roads = {},
  }: {
    here?: string[];
    coming?: string[];
    done?: string[];
    roads?: Record<string, { orderedIds: string[]; mark?: string }>;
  },
): PeopleInput {
  const lookup = (id: string): LessonLookup =>
    here.includes(id)
      ? { kind: 'here', entry: entry(id) }
      : coming.includes(id)
        ? { kind: 'coming', courseId: 'simple-bible' }
        : { kind: 'absent' };
  return {
    people,
    lookup,
    done: new Set(done),
    roads: new Map(
      Object.entries(roads).map(([k, v]) => [
        k,
        { orderedIds: v.orderedIds, mark: v.mark ?? null },
      ]),
    ),
  };
}

const states = (i: PeopleInput) =>
  peopleViews(i).map((v) => [v.person.id, v.lessons.map((l) => `${l.lessonId}:${l.state}`)]);

describe('People of the Bible on the phone (D96)', () => {
  const david = person('david', ['sb-25-01', 'sb-25-02', 'db-12-01']);
  const all = ['sb-25-01', 'sb-25-02', 'db-12-01'];

  it("D96: a person's first lesson is open; each next one opens once the one before it is done", () => {
    expect(states(input([david], { here: all }))).toEqual([
      ['david', ['sb-25-01:open', 'sb-25-02:locked', 'db-12-01:locked']],
    ]);
    expect(states(input([david], { here: all, done: ['sb-25-01'] }))).toEqual([
      ['david', ['sb-25-01:done', 'sb-25-02:open', 'db-12-01:locked']],
    ]);
  });

  it('D96: a lesson done anywhere is done here, and progress counts it once', () => {
    const [view] = peopleViews(input([david], { here: all, done: ['sb-25-01', 'db-12-01'] }));
    expect(view?.lessons.map((l) => l.state)).toEqual(['done', 'open', 'done']);
    expect(view?.done).toBe(2);
  });

  it('D96: a lesson its course road already opens shows open, even if the person is behind', () => {
    const roads = { 'simple-bible': { orderedIds: ['sb-25-01', 'sb-25-02'], mark: 'sb-25-02' } };
    expect(states(input([david], { here: all, roads }))).toEqual([
      ['david', ['sb-25-01:open', 'sb-25-02:open', 'db-12-01:locked']],
    ]);
  });

  it('R23, D96: lessons this build does not show are left out and the chain closes over them', () => {
    expect(states(input([david], { here: ['sb-25-01', 'db-12-01'], done: ['sb-25-01'] }))).toEqual([
      ['david', ['sb-25-01:done', 'db-12-01:open']],
    ]);
  });

  it('R22, D96: a lesson in a pack not downloaded yet stays in the chain, without its content', () => {
    const [view] = peopleViews(
      input([david], { here: ['sb-25-01', 'db-12-01'], coming: ['sb-25-02'], done: ['sb-25-01'] }),
    );
    expect(view?.lessons.map((l) => [l.lessonId, l.state, l.entry === null])).toEqual([
      ['sb-25-01', 'done', false],
      ['sb-25-02', 'open', true],
      ['db-12-01', 'locked', false],
    ]);
  });

  it('R23, D96: a person with no lesson in this build is hidden; the others keep their order', () => {
    const noah = person('noah', ['sb-3-01'], 2);
    const ruth = person('ruth', ['sb-14-01'], 3);
    expect(
      peopleViews(input([david, noah, ruth], { here: ['sb-25-01', 'sb-14-01'] })).map(
        (v) => v.person.id,
      ),
    ).toEqual(['david', 'ruth']);
    expect(phonePaths(input([david, noah], { here: ['sb-25-01'] }))).toEqual([
      { personId: 'david', lessonIds: ['sb-25-01'] },
    ]);
  });

  it('D96: the lesson screen plays a lesson some person opens, and refuses the next one', () => {
    const i = input([david], { here: all });
    expect(openInSomePerson('sb-25-01', i)).toBe(true);
    expect(openInSomePerson('sb-25-02', i)).toBe(false);
    expect(openInSomePerson('sb-25-02', input([david], { here: all, done: ['sb-25-01'] }))).toBe(
      true,
    );
  });

  it('D96: a lesson shared by two people opens if either list opens it', () => {
    const jonathan = person('jonathan', ['sb-25-02'], 2);
    const i = input([david, jonathan], { here: all });
    expect(openInSomePerson('sb-25-02', i)).toBe(true);
    expect(
      peopleViews(i).map((v) => v.lessons.find((l) => l.lessonId === 'sb-25-02')?.state),
    ).toEqual(['locked', 'open']);
  });
});
