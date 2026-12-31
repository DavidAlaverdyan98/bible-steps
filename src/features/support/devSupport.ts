import { fakeSupportSource } from './fakeSupportSource';
import type { SupportSource } from './supportSource';

/*
 * D92: the test payment source, in development builds only. This is the one app file that
 * imports it. On the preview and production channels Metro bundles devSupport.empty.ts instead
 * (scripts/metro-dev-content.js), so the fake store isn't inside those builds;
 * `npm run check:release` and `npm run check:release-bundle` check it.
 */
export const testSupportSource: SupportSource | null = fakeSupportSource;
