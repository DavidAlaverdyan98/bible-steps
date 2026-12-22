import type { ReactNode } from 'react';

import { LampStyleProvider } from '@/ui/hero/LampStyleContext';

import { useHeroLamp } from './useSupport';

/** D92: every hero inside wears the signed-in user's lamp (the original with the flag off). */
export function SupportLampProvider({ children }: { children: ReactNode }) {
  const lamp = useHeroLamp();
  return <LampStyleProvider lamp={lamp}>{children}</LampStyleProvider>;
}

/** D92: sign-up and onboarding always show the original lamp. */
export function OriginalLamp({ children }: { children: ReactNode }) {
  return <LampStyleProvider lamp="original">{children}</LampStyleProvider>;
}
