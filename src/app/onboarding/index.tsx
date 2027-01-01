import { router } from 'expo-router';

import { LanguageStep } from '@/features/onboarding/LanguageStep';

/** S01, then the start page (D106): sign in, or continue as a guest. */
export default function LanguageScreen() {
  return (
    <LanguageStep onDone={() => router.push({ pathname: '/sign-up', params: { mode: 'start' } })} />
  );
}
