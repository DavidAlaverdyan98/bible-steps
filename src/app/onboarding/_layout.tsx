import { Stack } from 'expo-router';

import { OriginalLamp } from '@/features/support/SupportLampProvider';
import { useTheme } from '@/ui/theme';

/** D92: onboarding always shows the original lamp. */
export default function OnboardingLayout() {
  const { colors } = useTheme();
  return (
    <OriginalLamp>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      />
    </OriginalLamp>
  );
}
