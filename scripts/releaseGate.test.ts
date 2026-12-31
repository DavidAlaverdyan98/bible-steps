import { fakeLesson, fakeRussianLessons, lessonPath } from '../src/content/fixtures';
import { approvedSummary, gateRuns } from './releaseGate';

describe('release gate (D99)', () => {
  it('D99: runs by hand always, and in EAS only for production builds', () => {
    expect(gateRuns(false, 'development')).toBe(true);
    expect(gateRuns(true, 'production')).toBe(true);
    // Unset means production (D27).
    expect(gateRuns(true, undefined)).toBe(true);
    expect(gateRuns(true, 'preview')).toBe(false);
    expect(gateRuns(true, 'development')).toBe(false);
  });

  it('D99: names every language for each course, so a missing one shows as 0', () => {
    const approved = (o: Record<string, unknown>) => fakeLesson({ status: 'approved', ...o });
    const lessons = [
      approved({ lang: 'en' }),
      approved({ lang: 'hy' }),
      fakeLesson({ lang: 'hy', id: 'fc-1-02', position: 2 }),
      ...fakeRussianLessons(),
    ];
    expect(approvedSummary(lessons.map((data) => ({ path: lessonPath(data), data })))).toEqual([
      'fake-course: hy 1, en 1, ru 0 approved',
    ]);
  });
});
