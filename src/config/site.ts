/**
 * The website (D107): THE ONE PLACE for its domain and the addresses of its pages. The invite
 * links (inviteDomain.ts, D20, D77), the privacy and terms links (R27) and the account-deletion
 * page (R28, for Google Play) are all built from here. The pages themselves live in `website/`.
 * Changing the domain is native config (iOS associated domain, Android app link): make new builds
 * and bump `version` in app.json (D72, D90). A changed page path reaches phones with an update.
 */
export const SITE_DOMAIN = 'bible.day-step.com';

export const SITE_URL = `https://${SITE_DOMAIN}`;

/** R27: linked from the sign-up boxes, Me → All settings and the support screen. */
export const PRIVACY_URL = `${SITE_URL}/privacy`;

/** R27: linked from the sign-up boxes, Me → All settings and the support screen. */
export const TERMS_URL = `${SITE_URL}/terms`;

/** R28: how to delete an account, in the app or by email (for the Play Console). */
export const DELETE_ACCOUNT_URL = `${SITE_URL}/delete-account`;
