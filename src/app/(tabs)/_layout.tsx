import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';

import { useSettings } from '@/state/settings';
import { useTheme } from '@/ui/theme';
import { fontFamily } from '@/ui/tokens';

/** Home and Me (Courses arrives in Step 3, Friends in Step 4). New users go to onboarding first. */
export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const onboardingDone = useSettings((s) => s.onboardingDone);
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
