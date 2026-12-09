import { env } from '@/config/env';
import { signUpRequired } from '@/domain/consent.ts';
import { visibleTo } from '@/domain/ownership.ts';
import { useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';

/**
 * R25, D34: whether this phone must sign up before another lesson. Never in a build without
 * accounts (D44). Read from the stores at the moment it is called, not as a live hook: finishing a
 * lesson must not throw the user out of its Complete screen.
 */
export function mustSignUp(): boolean {
  if (!env.supabase) return false;
  return signUpRequired({
    signedIn: useAccount.getState().consent === 'none',
    // D63: lessons kept from an ended account don't count for whoever uses the phone now.
    finishedLessons: visibleTo(useProgress.getState().results, useAccount.getState().userId).filter(
      (r) => r.kind === 'lesson',
    ).length,
  });
}
