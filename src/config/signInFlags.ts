/**
 * D105: THE SETTING for Facebook sign-in. Off: S11 shows no Facebook button. Turn it on only after
 * the Meta app is live and the Facebook provider is set in the Supabase dashboard
 * (docs/runbooks/sign-in-setup.md). It needs no new build: it reaches phones with the next build
 * or EAS Update.
 */
export const FACEBOOK_SIGN_IN_ENABLED = false;

/** Whether S11 shows "Continue with Facebook". */
export function facebookSignInShown(flag: boolean = FACEBOOK_SIGN_IN_ENABLED): boolean {
  return flag;
}
