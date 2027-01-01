/**
 * D92: support is a normal part of the app (My lamps, the badge, chosen lamps). Development builds
 * can turn it off for one run from the dev gallery; release builds always have it.
 */
export function supportEnabled(isDev: boolean, devOverride: boolean | null): boolean {
  return isDev && devOverride !== null ? devOverride : true;
}

/**
 * D92: THE SETTING PER STORE. Whether the Support card and screens show on Android (Google Play)
 * and on iPhone (the App Store). Turn one store off here to launch the other first; it reaches
 * phones with the next build or update. Even when on, the card shows only once the store
 * returns prices for our products, and verify-support needs that store's secrets
 * (docs/runbooks/support-setup.md).
 */
export const SUPPORT_GOOGLE_ENABLED = true;
export const SUPPORT_APPLE_ENABLED = true;

export type StoreFlags = { google: boolean; apple: boolean };
const STORE_FLAGS: StoreFlags = { google: SUPPORT_GOOGLE_ENABLED, apple: SUPPORT_APPLE_ENABLED };

/**
 * Whether this phone's store may sell support. No store (web): never. Development builds: on
 * unless the dev gallery turns it off (they test with the test payment source). Release builds
 * follow the store's setting.
 */
export function supportStoreEnabled(
  store: 'google' | 'apple' | null,
  isDev: boolean,
  devOverride: boolean | null,
  flags: StoreFlags = STORE_FLAGS,
): boolean {
  if (store === null) return false;
  return isDev ? (devOverride ?? true) : flags[store];
}

/** D106: the one EAS Update channel whose builds use the test payment source. */
export const TEST_PAYMENTS_CHANNEL = 'preview';

/**
 * D92, D106: whether support runs on the test payment source (no store, no money) instead of
 * real store payments.
 * - Development builds: yes, unless the dev gallery turns it off.
 * - Preview builds (installed from a link, so the stores can't sell to them): yes, always, with
 *   "Test payment, no money is taken" on screen.
 * - store-test and production builds: never. Both the build's own channel (`buildChannel`, fixed
 *   in the installed build) and the store-test marker must allow it, and Metro leaves the test
 *   source out of production and store-test bundles (`hasTestSource` is then false).
 */
export function testPaymentsOn(s: {
  isDev: boolean;
  devFakeStore: boolean;
  hasTestSource: boolean;
  buildChannel: string | null;
  storeTest: boolean;
}): boolean {
  if (!s.hasTestSource) return false;
  if (s.isDev) return s.devFakeStore;
  return s.buildChannel === TEST_PAYMENTS_CHANNEL && !s.storeTest;
}
