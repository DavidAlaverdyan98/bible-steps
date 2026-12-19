import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';

import { useAccount } from '@/state/account';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/ui/theme';
import { RoadTabBar } from '@/ui/RoadTabBar';

/** Learn, Courses, Friends and Me. New users go to onboarding first. */
export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const onboardingDone = useSettings((s) => s.onboardingDone);
  const consent = useAccount((s) => s.consent);
  // D57, D58: signed in without (current) consent: the boxes come before anything else.
  if (consent === 'first' || consent === 'new_terms') {
    return <Redirect href={{ pathname: '/sign-up', params: { mode: 'consent' } }} />;
  }
  if (!onboardingDone) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      // A render function, not the component itself: React Navigation calls tabBar as a plain
      // function, and RoadTabBar uses hooks (the React Compiler's memo cache).
      tabBar={(props) => <RoadTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="courses" options={{ title: t('tabs.courses') }} />
      <Tabs.Screen name="friends" options={{ title: t('tabs.friends') }} />
      <Tabs.Screen name="me" options={{ title: t('tabs.me') }} />
    </Tabs>
  );
}
