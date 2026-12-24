/**
 * D92: optional support is built behind this flag. Off in every build until David turns it on
 * here. In development builds the dev gallery can turn it on for this run of the app only.
 */
export const SUPPORT_ENABLED = false;

/**
 * Whether support (My lamps, the badge, chosen lamps, "Support Bible Steps") is on. A development
 * override counts only in a development build; release builds always follow `flag`.
 */
export function supportEnabled(
  isDev: boolean,
  devOverride: boolean | null,
  flag: boolean = SUPPORT_ENABLED,
): boolean {
  return isDev && devOverride !== null ? devOverride : flag;
}

/**
 * D92: each store has its own switch, off until that store's products and server secrets are set
 * up (docs/runbooks/support-setup.md). The support screens open only where this phone's store is on.
 */
export const SUPPORT_GOOGLE_ENABLED = false;
export const SUPPORT_APPLE_ENABLED = false;

export type StoreFlags = { google: boolean; apple: boolean };
const STORE_FLAGS: StoreFlags = { google: SUPPORT_GOOGLE_ENABLED, apple: SUPPORT_APPLE_ENABLED };

/**
 * Whether this phone's store may sell support. No store (web): never. A development override
 * counts only in a development build, as for `supportEnabled`.
 */
export function supportStoreEnabled(
  store: 'google' | 'apple' | null,
  isDev: boolean,
  devOverride: boolean | null,
  flags: StoreFlags = STORE_FLAGS,
): boolean {
  if (store === null) return false;
  return isDev && devOverride !== null ? devOverride : flags[store];
}
