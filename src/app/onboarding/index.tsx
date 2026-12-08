import { router } from 'expo-router';

import { LanguageStep } from '@/features/onboarding/LanguageStep';

export default function LanguageScreen() {
  return <LanguageStep onDone={() => router.push('/onboarding/course')} />;
}
