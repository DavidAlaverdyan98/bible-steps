import { env } from '@/config/env';
import { signUpRequired } from '@/domain/consent.ts';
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
    finishedLessons: useProgress.getState().results.filter((r) => r.kind === 'lesson').length,
  });
}
