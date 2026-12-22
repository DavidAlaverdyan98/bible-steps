import { createContext, useContext, type ReactNode } from 'react';

import { DEFAULT_LAMP_STYLE, type LampStyleId } from './lampStyles';

const LampStyleContext = createContext<LampStyleId>(DEFAULT_LAMP_STYLE);

/**
 * D92: the lamp every `<Hero />` inside wears unless it is given one. The root layout provides the
 * signed-in user's lamp; sign-up and onboarding provide the original.
 */
export function LampStyleProvider({ lamp, children }: { lamp: LampStyleId; children: ReactNode }) {
  return <LampStyleContext.Provider value={lamp}>{children}</LampStyleContext.Provider>;
}

export function useLampStyle(): LampStyleId {
  return useContext(LampStyleContext);
}
