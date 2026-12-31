// GENERATED – do not edit. Copied from src/domain/consent.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* Consent at sign-up (R27, D22, D57, D58). */

/** The consent fields of a profile, as the server stores them (ISO times or null). */
export type ConsentRecord = {
  consentLearningDataAt: string | null;
  termsVersion: string | null;
  termsAcceptedAt: string | null;
  ageConfirmedAt: string | null;
};

/**
 * What the app must ask before anything syncs: nothing; the first consent of an account that never
 * gave it (D58: Cancel deletes the new account); or the current terms again (D57: Cancel signs out).
 */
export type ConsentNeed = 'none' | 'first' | 'new_terms';

export function consentNeeded(profile: ConsentRecord, termsVersion: string): ConsentNeed {
  if (profile.consentLearningDataAt === null || profile.ageConfirmedAt === null) return 'first';
  if (profile.termsAcceptedAt === null || profile.termsVersion !== termsVersion) return 'new_terms';
  return 'none';
}

/* D104 replaced D34's required sign-up: see signUpOffer.ts. */
