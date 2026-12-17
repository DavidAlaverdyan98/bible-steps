/**
 * The support address users write to (Me → Contact us; store rules for user content, privacy.md
 * "Moderation", D80). THE ONE PLACE TO CHANGE IT. `.example` is reserved for placeholders, so it
 * never reaches someone else's inbox. It isn't secret and is the same in every build, so it is a
 * constant, not an EXPO_PUBLIC_ variable; a new address reaches phones with the next update.
 */
export const SUPPORT_EMAIL = 'support@biblesteps.example';

/**
 * A `mailto:` link with only a subject. Never add the username, user ID or anything else about
 * the user (privacy.md): they choose what to write.
 */
export function supportMailto(email: string = SUPPORT_EMAIL): string {
  return `mailto:${email}?subject=${encodeURIComponent('Bible Steps')}`;
}
