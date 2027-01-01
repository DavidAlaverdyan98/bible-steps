// GENERATED – do not edit. Copied from src/domain/signUpOffer.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { LATE_WINDOW_HOURS, SIGNUP_REMINDER_DAYS } from './config.ts';
import { isUnsent } from './preview.ts';
import type { SessionResult } from './types.ts';

/* D104, D106: learning without an account. No sign-up screen opens by itself: the first finished
   lesson starts a gentle Home reminder, shown at most once a week. Times are ISO strings passed in. */

const MS_PER_HOUR = 3_600_000;

export type SignUpState = {
  /** D44: this build has accounts (Supabase settings present). */
  accountsOn: boolean;
  signedIn: boolean;
  /** Lesson results visible without an account. */
  finishedLessons: number;
};

/** D104: when the reminder was started, S11 closed or the reminder closed ("Not now"); null if never. */
type Asked = { askedAt: string | null };

/**
 * D106 (was D104's S11 after lesson 1): whether a finished lesson starts the weekly reminder's
 * clock now, once, for someone without an account. The Home card comes SIGNUP_REMINDER_DAYS later.
 */
export function startsSignUpReminder(s: SignUpState & Asked): boolean {
  return s.accountsOn && !s.signedIn && s.finishedLessons > 0 && s.askedAt === null;
}

/** D104: the Home card "Save your progress": SIGNUP_REMINDER_DAYS after it was last asked. */
export function signUpReminderDue(s: SignUpState & Asked & { now: string }): boolean {
  if (!s.accountsOn || s.signedIn || s.finishedLessons === 0 || s.askedAt === null) return false;
  const asked = Date.parse(s.askedAt);
  const now = Date.parse(s.now);
  if (Number.isNaN(asked) || Number.isNaN(now)) return false;
  return now - asked >= SIGNUP_REMINDER_DAYS * 24 * MS_PER_HOUR;
}

/**
 * D104: signing in to an existing account, saved lessons older than 48 hours unlock but add no
 * past streak days (R31). Then Home says so once, before they are sent.
 */
export function savedLessonsNoteNeeded(s: {
  existingAccount: boolean;
  results: readonly Pick<SessionResult, 'sync' | 'finishedAt'>[];
  now: string;
}): boolean {
  if (!s.existingAccount) return false;
  const now = Date.parse(s.now);
  return s.results.some(
    (r) => isUnsent(r) && now - Date.parse(r.finishedAt) > LATE_WINDOW_HOURS * MS_PER_HOUR,
  );
}
