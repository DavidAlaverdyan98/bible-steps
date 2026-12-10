import type { ReactNode } from 'react';

import { graceDayShowing } from '@/domain/streak.ts';
import { useStreak } from '@/state/selectors';
import { HeroStreakProvider } from '@/ui/hero/HeroStreak';

/** D36: gives every hero the current streak, so its flame shows it. Once, at the app's root. */
export function HeroStreakBridge({ children }: { children: ReactNode }) {
  const streak = useStreak();
  return (
    <HeroStreakProvider value={{ streak: streak.current, dimmed: graceDayShowing(streak) }}>
      {children}
    </HeroStreakProvider>
  );
}
