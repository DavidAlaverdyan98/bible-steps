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
