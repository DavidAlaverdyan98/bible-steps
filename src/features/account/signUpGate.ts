import { env } from '@/config/env';
import { visibleTo } from '@/domain/ownership.ts';
import { offerSignUpAfterLesson, signUpReminderDue } from '@/domain/signUpOffer.ts';
import type { SessionResult } from '@/domain/types.ts';
import { now } from '@/lib/clock';
import { useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { useSettings } from '@/state/settings';

/* R25, D104: sign-up is offered, never required, for learning. Lessons, Practice and the streak
   work without an account; Friends, challenges and Support still need one. */

function finishedLessons(results: readonly SessionResult[], userId: string | null): number {
  // D63: lessons kept from an ended account don't count for whoever uses the phone now.
  return visibleTo(results, userId).filter((r) => r.kind === 'lesson').length;
}

/** Signed in with consent. */
function signedIn(account: { userId: string | null; consent: string | null }): boolean {
  return account.userId !== null && account.consent === 'none';
}

/**
 * D104: after a finished lesson, whether S11 should open now (once, after the first lesson
 * without an account). Opening it counts as asked, so "Not now" brings the Home reminder a week
 * later. Read from the stores when called, not as a live hook.
 */
export function offerSignUpNow(): boolean {
  const account = useAccount.getState();
  const settings = useSettings.getState();
  const offer = offerSignUpAfterLesson({
    accountsOn: env.supabase !== undefined,
    signedIn: signedIn(account),
    finishedLessons: finishedLessons(useProgress.getState().results, account.userId),
    askedAt: settings.signUpAskedAt,
  });
  if (offer) settings.markSignUpAsked(now().toISOString());
  return offer;
}

/** D104: whether the Home card "Save your progress" shows (at most once a week). */
export function useSignUpReminder(): boolean {
  const userId = useAccount((s) => s.userId);
  const consent = useAccount((s) => s.consent);
  const askedAt = useSettings((s) => s.signUpAskedAt);
  const results = useProgress((s) => s.results);
  return signUpReminderDue({
    accountsOn: env.supabase !== undefined,
    signedIn: signedIn({ userId, consent }),
    finishedLessons: finishedLessons(results, userId),
    askedAt,
    now: now().toISOString(),
  });
}

/** D104: "Not now" on the Home reminder or on S11: asked again in a week. */
export function signUpNotNow(): void {
  useSettings.getState().markSignUpAsked(now().toISOString());
}

/** D104: whether this phone can make an account and nobody is signed in (Me shows its card). */
export function useCanSaveProgress(): boolean {
  const userId = useAccount((s) => s.userId);
  const consent = useAccount((s) => s.consent);
  return env.supabase !== undefined && !signedIn({ userId, consent });
}
