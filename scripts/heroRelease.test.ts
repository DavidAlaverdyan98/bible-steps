import { heroesOutline, renderBundle } from './content-files';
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

it('D108: the locked-row outline lists paid lessons with titles only, never a body; production only approved', () => {
  const paths = ['01', '02', '03'].map((n) => `content/courses/bible-people/en/level-2/pp-2-${n}.json`);
  const all = heroesOutline(paths, () => true);
  expect(all.map((e) => e.id)).toEqual(['pp-2-02', 'pp-2-03']);
  for (const entry of all) {
    expect(Object.keys(entry).sort()).toEqual(['id', 'lang', 'level', 'passageLabel', 'passageRef', 'position', 'title']);
  }
  const text = JSON.stringify(all);
  expect(containsPaidExercise(text, paidExerciseIds())).toBe(false);
  expect(text).not.toMatch(/exercises|summary|reflection/);
  expect(heroesOutline(paths, (p) => p.endsWith('pp-2-03.json')).map((e) => e.id)).toEqual(['pp-2-03']);
  // Generated files: every build has an outline; the test course has none.
  expect(renderBundle(paths, 'app')).toContain('export const heroesOutline');
  expect(renderBundle(paths, 'test-course')).not.toContain('heroesOutline');
});
