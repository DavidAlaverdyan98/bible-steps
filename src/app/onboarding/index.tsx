import { router } from 'expo-router';

import { env } from '@/config/env';
import { LanguageStep } from '@/features/onboarding/LanguageStep';

export default function LanguageScreen() {
  return (
    <LanguageStep
      onDone={() => router.push('/onboarding/course')}
      onHaveAccount={
        env.supabase
          ? () => router.push({ pathname: '/sign-up', params: { mode: 'sign_in' } })
          : undefined
      }
    />
  );
}
