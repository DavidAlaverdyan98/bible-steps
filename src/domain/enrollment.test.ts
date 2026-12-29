import { enroll, mergeServerCourses, unenroll, type Enrollment } from './enrollment.ts';

const T1 = '2027-01-01T10:00:00.000Z';
const T2 = '2027-01-05T10:00:00.000Z';
const T3 = '2027-01-09T10:00:00.000Z';
const sb: Enrollment = { courseId: 'simple-bible', addedAt: T1, active: true };

describe('enrollment', () => {
  it('R2, R6: any course can be added; there is no limit', () => {
    let list: readonly Enrollment[] = [];
    for (const [i, id] of ['a', 'b', 'c', 'd', 'e'].entries())
      list = enroll(list, id, `${T1}#${i}`);
    expect(list.map((c) => [c.courseId, c.active])).toEqual([
      ['a', true],
      ['b', true],
      ['c', true],
      ['d', true],
      ['e', true],
    ]);
  });

  it('R5: removing keeps the course (inactive); adding again makes it the most recently added', () => {
    const removed = unenroll([sb], 'simple-bible');
    expect(removed).toEqual([{ ...sb, active: false }]);
    expect(enroll(removed, 'simple-bible', T3)).toEqual([{ ...sb, addedAt: T3, active: true }]);
    // Adding a course that is already active changes nothing.
    expect(enroll([sb], 'simple-bible', T3)).toEqual([sb]);
    // Removing an unknown course changes nothing.
    expect(unenroll([sb], 'other')).toEqual([sb]);
  });

  it("R5, R29: the server's list wins, except for changes not sent yet", () => {
    const local: Enrollment[] = [sb, { courseId: 'deeper', addedAt: T2, active: true }];
    const server = [
      { courseId: 'simple-bible', active: false, addedAt: T1 },
      { courseId: 'deeper', active: false, addedAt: T2 },
      { courseId: 'apologetics', active: true, addedAt: T3 },
    ];
    expect(mergeServerCourses(local, server, ['deeper'])).toEqual([
      { ...sb, active: false },
      { courseId: 'deeper', addedAt: T2, active: true }, // its add is still on its way
      { courseId: 'apologetics', addedAt: T3, active: true }, // added on another phone
    ]);
  });

  it('R5: a course only on this phone stays; a server course without a date keeps the local one', () => {
    const local: Enrollment[] = [sb, { courseId: 'deeper', addedAt: T2, active: true }];
    expect(mergeServerCourses(local, [{ courseId: 'simple-bible', active: true }], [])).toEqual(
      local,
    );
  });
});

describe('People of the Bible (D98)', () => {
  it('D98: the server keeps a row for People of the Bible, but it never joins "my courses"', () => {
    const server = [
      { courseId: 'simple-bible', active: true, addedAt: '2027-01-01T00:00:00.000Z' },
      { courseId: 'bible-people', active: true, addedAt: '2027-01-02T00:00:00.000Z' },
    ];
    expect(mergeServerCourses([], server, []).map((c) => c.courseId)).toEqual(['simple-bible']);
  });
});
