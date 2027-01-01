import type { HeroesAccessInfo } from '@/api/heroesApi';
import { memoryKeyValue } from '@/data/keyValue';

import { createHeroesStore, heroesKeepFor, heroesUnlockedFor, mergeHeroes } from './heroes';

const access = (over: Partial<HeroesAccessInfo> = {}): HeroesAccessInfo => ({
  status: 'active',
  plan: 'monthly',
  nextPlan: null,
  store: 'google',
  isTest: true,
  simulated: true,
  renews: true,
  paidUntil: '2030-02-01T00:00:00.000Z',
  graceUntil: null,
  accessUntil: '2030-02-01T00:00:00.000Z',
  offlineUntil: '2030-01-08T00:00:00.000Z',
  verifiedAt: '2030-01-01T00:00:00.000Z',
  mine: false,
  ...over,
});

it('D108: paid lessons open only for the same account, within the offline permission', () => {
  const s = { access: access(), owner: null };
  expect(heroesUnlockedFor(s, null, '2030-01-03T00:00:00.000Z')).toBe(true);
  expect(heroesUnlockedFor(s, 'someone', '2030-01-03T00:00:00.000Z')).toBe(false);
  expect(heroesUnlockedFor(s, null, '2030-01-08T00:00:00.000Z')).toBe(false);
  expect(heroesKeepFor(s, null, '2030-01-08T00:00:00.000Z')).toBe(false);
  expect(heroesKeepFor(s, 'someone', '2030-01-03T00:00:00.000Z')).toBe(false);
});

it('D108: a turned-back clock locks until the next check, and keeps the downloads', () => {
  const s = { access: access(), owner: null };
  expect(heroesUnlockedFor(s, null, '2029-12-31T23:00:00.000Z')).toBe(false);
  expect(heroesKeepFor(s, null, '2029-12-31T23:00:00.000Z')).toBe(true);
});

it('D43: a damaged saved access is dropped, and it persists without any store proof', async () => {
  const kv = memoryKeyValue();
  const store = createHeroesStore(kv);
  expect(mergeHeroes({ access: { status: 'x' }, owner: null }, store.getState()).access).toBeNull();
  store.getState().set(access(), 'user-1');
  await new Promise((r) => setTimeout(r, 0));
  const saved = JSON.stringify(kv.snapshot());
  expect(saved).toContain('offlineUntil');
  expect(saved).not.toMatch(/token|signedTransaction|purchaseToken/i);
});
