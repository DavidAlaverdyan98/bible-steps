import type { HeroesSource } from '@/features/heroes/heroesSource';

import type { SupportSource } from './supportSource';

/* Empty twin bundled by Metro on the production channel and in store-test builds (D92, D106,
   scripts/metro-dev-content.js): no test payment source. Must not import the fake stores. */
export const testSupportSource: SupportSource | null = null;
export const testHeroesStore: (HeroesSource & { forget: () => Promise<void> }) | null = null;
