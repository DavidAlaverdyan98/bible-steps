import {
  HEROES_FRESH_CHECK_MINUTES,
  HEROES_RETENTION_MONTHS,
  heroesCheckIsFresh,
  heroesOfflineUntil,
  heroesOpen,
  heroesRateWindow,
  heroesRetentionCutoff,
  heroesLessonIsPaid,
  heroesPaidAt,
  heroesPracticeAnswers,
  needsHeroesSubscription,
} from './heroAccess.ts';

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

const verified = '2027-01-10T12:00:00.000Z';

it('D108: offline use lasts seven days from the server check, never past the paid date', () => {
  expect(heroesOfflineUntil('2027-03-01T00:00:00.000Z', verified)).toBe('2027-01-17T12:00:00.000Z');
  expect(heroesOfflineUntil('2027-01-12T00:00:00.000Z', verified)).toBe('2027-01-12T00:00:00.000Z');
  expect(heroesOfflineUntil(null, verified)).toBeNull();
  expect(heroesOfflineUntil('2027-01-09T00:00:00.000Z', verified)).toBeNull();
});

it('D108: paid lessons open only inside the offline permission', () => {
  const p = { verifiedAt: verified, offlineUntil: '2027-01-17T12:00:00.000Z' };
  expect(heroesOpen(p, '2027-01-11T00:00:00.000Z')).toBe(true);
  expect(heroesOpen(p, '2027-01-17T12:00:00.000Z')).toBe(false);
  expect(heroesOpen(null, '2027-01-11T00:00:00.000Z')).toBe(false);
  expect(heroesOpen({ ...p, offlineUntil: null }, '2027-01-11T00:00:00.000Z')).toBe(false);
});

it('D108: a clock turned back before the server check locks until the next check', () => {
  const p = { verifiedAt: verified, offlineUntil: '2027-01-17T12:00:00.000Z' };
  // A few minutes of drift between phone and server are normal.
  expect(heroesOpen(p, '2027-01-10T11:56:00.000Z')).toBe(true);
  expect(heroesOpen(p, '2027-01-10T11:00:00.000Z')).toBe(false);
  expect(heroesOpen(p, '2026-12-01T00:00:00.000Z')).toBe(false);
});

it('D108: a store check from the last hour is enough for access and downloads', () => {
  expect(HEROES_FRESH_CHECK_MINUTES).toBe(60);
  expect(heroesCheckIsFresh(verified, '2027-01-10T12:59:59.000Z')).toBe(true);
  expect(heroesCheckIsFresh(verified, '2027-01-10T13:00:00.000Z')).toBe(false);
  // A check "from the future" (server clock moved) is not trusted.
  expect(heroesCheckIsFresh(verified, '2027-01-10T11:00:00.000Z')).toBe(false);
});

it('D108: unclaimed purchase records are deleted 12 months after access ended', () => {
  expect(HEROES_RETENTION_MONTHS).toBe(12);
  expect(heroesRetentionCutoff('2028-03-15T08:00:00.000Z')).toBe('2027-03-15T08:00:00.000Z');
  expect(heroesRetentionCutoff('2028-02-29T00:00:00.000Z')).toBe('2027-02-28T00:00:00.000Z');
});

it('D108: rate limits count per clock hour', () => {
  expect(heroesRateWindow('2027-01-10T12:34:56.789Z')).toBe('2027-01-10T12:00:00.000Z');
  expect(heroesRateWindow('2027-01-10T12:00:00.000Z')).toBe('2027-01-10T12:00:00.000Z');
});

it('D108: a lesson ID tells whether it needs Bible Heroes (the first lesson of a hero never does)', () => {
  expect(heroesLessonIsPaid('bible-people', 'pp-2-01')).toBe(false);
  expect(heroesLessonIsPaid('bible-people', 'pp-2-02')).toBe(true);
  expect(heroesLessonIsPaid('bible-people', 'pp-36-75')).toBe(true);
  expect(heroesLessonIsPaid('simple-bible', 'sb-1-02')).toBe(false);
  expect(heroesLessonIsPaid('bible-people', 'not-an-id')).toBe(false);
});

it('D108: a paid period covers its start and stops just before its end', () => {
  const periods = [{ start: '2030-01-01T00:00:00.000Z', end: '2030-02-01T00:00:00.000Z' }];
  expect(heroesPaidAt(periods, '2030-01-01T00:00:00.000Z')).toBe(true);
  expect(heroesPaidAt(periods, '2030-01-31T23:59:59.999Z')).toBe(true);
  expect(heroesPaidAt(periods, '2030-02-01T00:00:00.000Z')).toBe(false);
  expect(heroesPaidAt([], '2030-01-15T00:00:00.000Z')).toBe(false);
});

it('D108: Practice answers on paid exercises count only inside a paid period; free ones always', () => {
  const answers = [
    { exerciseId: 'pp-2-01-e1', correct: true },
    { exerciseId: 'pp-2-02-e3', correct: false },
    { exerciseId: 'sb-1-02-e1', correct: true },
  ];
  expect(heroesPracticeAnswers(answers, false).map((a) => a.exerciseId)).toEqual([
    'pp-2-01-e1',
    'sb-1-02-e1',
  ]);
  expect(heroesPracticeAnswers(answers, true)).toEqual(answers);
});
