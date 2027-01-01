import { deviceKeyValue } from '@/data/storage';
import { createFakeHeroesStore, fakePlatform } from '@/features/heroes/fakeHeroesStore';
import type { HeroesSource } from '@/features/heroes/heroesSource';

import { fakeSupportSource } from './fakeSupportSource';
import type { SupportSource } from './supportSource';

/*
 * D92, D106: the test payment sources, in development and preview builds only. This is the one app
 * file that imports them. On the production channel and in store-test builds Metro bundles
 * devSupport.empty.ts instead (scripts/metro-dev-content.js), so the fake stores aren't inside
 * those builds; `npm run check:release` and `npm run check:release-bundle` check it.
 */
export const testSupportSource: SupportSource | null = fakeSupportSource;

/** D108, H9: the simulated Bible Heroes store (its server side runs only on non-production servers). */
export const testHeroesStore: (HeroesSource & { forget: () => Promise<void> }) | null =
  createFakeHeroesStore(deviceKeyValue, fakePlatform());
