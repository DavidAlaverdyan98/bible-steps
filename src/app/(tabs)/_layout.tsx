import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';

import { useAccount } from '@/state/account';
import { useSettings } from '@/state/settings';
import { useTheme } from '@/ui/theme';
import { fontFamily } from '@/ui/tokens';

/** Home, Courses, Friends and Me. New users go to onboarding first. */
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
  const iconColor = (focused: boolean) => (focused ? colors.primaryText : colors.textMuted);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primaryText,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fontFamily[700] },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="home" color={iconColor(focused)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="courses"
        options={{
          title: t('tabs.courses'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="library" color={iconColor(focused)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="friends"
        options={{
          title: t('tabs.friends'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="people" color={iconColor(focused)} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="me"
        options={{
          title: t('tabs.me'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="person" color={iconColor(focused)} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
