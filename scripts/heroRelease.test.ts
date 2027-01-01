import { renderBundle } from './content-files';
import { containsPaidExercise, heroReleaseProblems, paidExerciseIds } from './heroRelease';

it('D108: approval never puts paid lessons in the app, including level one', () => {
  const paths = [1, 2].flatMap((level) =>
    ['01', '02'].map((n) => `content/courses/bible-people/en/level-${level}/pp-${level}-${n}.json`),
  );
  for (const kind of ['app', 'approved'] as const) {
    const bundle = renderBundle(paths, kind, () => true);
    for (const level of [1, 2]) {
      expect(bundle).toContain(`pp-${level}-01.json`);
      expect(bundle).not.toContain(`pp-${level}-02.json`);
    }
  }
});

it('D108: the release gate checks real lesson positions and all generated indices', () => {
  expect(heroReleaseProblems()).toEqual([]);
});

it('D108: safe outlines and free exercises pass, embedded paid exercises fail', () => {
  const ids = paidExerciseIds();
  expect(containsPaidExercise('pp-1-01-e1 pp-1-02 pp-2-01-e1', ids)).toBe(false);
  expect(containsPaidExercise('pp-1-02-e1', ids)).toBe(true);
  expect(containsPaidExercise('pp-36-02-e1', ids)).toBe(true);
});
