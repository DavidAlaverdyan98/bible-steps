import { needsHeroesSubscription } from './heroAccess.ts';

it('D108: only the first lesson of each hero is free, including Adam and Eve', () => {
  for (const level of [1, 2, 36]) {
    const hero = { course: 'bible-people', level };
    expect(needsHeroesSubscription({ ...hero, position: 1 })).toBe(false);
    expect(needsHeroesSubscription({ ...hero, position: 2 })).toBe(true);
    expect(needsHeroesSubscription({ ...hero, position: 12 })).toBe(true);
  }
});

it('D108: Simple Bible and Deeper Bible are free at every position', () => {
  for (const course of ['simple-bible', 'deeper-bible']) {
    expect(needsHeroesSubscription({ course, position: 1 })).toBe(false);
    expect(needsHeroesSubscription({ course, position: 20 })).toBe(false);
  }
});
