import type { SupportSource } from './supportSource';

/* Empty twin bundled by Metro on the preview and production channels (D92,
   scripts/metro-dev-content.js): no test payment source. Must not import the fake store. */
export const testSupportSource: SupportSource | null = null;
