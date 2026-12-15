import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

// Imported for its side effect: a wrong EXPO_PUBLIC_* value stops the app at startup (D27).
import '@/config/env';
import { startPacks } from '@/data/appPacks';
import { startReminders } from '@/data/appReminders';
import { accountDeps, startSyncTriggers } from '@/features/account/appAccount';
import { checkAccountAtStart, followProfileChanges } from '@/features/account/upkeep';
import { followAccountForFriends } from '@/features/friends/appFriends';
import { followServerCourses } from '@/features/courses/courseFlow';
import { HeroStreakBridge } from '@/features/hero/HeroStreakBridge';
import { initI18n } from '@/i18n';
import { useHydrated } from '@/state/hydration';
import { followSavedLanguage } from '@/state/language';
import { useReminderTaps } from '@/lib/notifications';
import { prepareSounds } from '@/lib/sounds';
import { useAppFonts } from '@/ui/fonts';
import { useTheme } from '@/ui/theme';

initI18n();
followSavedLanguage();
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const fontsReady = useAppFonts();
  // Saved settings and progress load in the background; showing Home before would flash "new user".
  const dataReady = useHydrated();
  const ready = fontsReady && dataReady;
  const { scheme, colors } = useTheme();

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // D37: load the six short sound effects once, after startup has painted.
  useEffect(() => {
    if (ready) prepareSounds();
  }, [ready]);

  // R22, R24: downloaded lesson packs, with or without an account.
  useEffect(() => (ready ? startPacks() : undefined), [ready]);

  // R21: gentle reminders, kept in step with the goal and the settings; a tap opens Home.
  useEffect(() => (ready ? startReminders() : undefined), [ready]);
  useReminderTaps();

  // Signed in: check the session and the terms version, send what waits, follow goal changes,
  // and sync when a lesson ends, the app comes to the front or the network comes back.
  useEffect(() => {
    const deps = ready ? accountDeps() : null;
    if (!deps) return;
    void checkAccountAtStart(deps);
    const stopProfile = followProfileChanges(deps);
    const stopCourses = followServerCourses(deps);
    const stopSync = startSyncTriggers(deps);
    // Another account, or none: forget the friends list and the saved invite (D59, D77).
    const stopFriends = followAccountForFriends();
    return () => {
      stopProfile();
      stopCourses();
      stopSync();
      stopFriends();
    };
  }, [ready]);

  if (!ready) return null;
  return (
    <HeroStreakBridge>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      />
    </HeroStreakBridge>
  );
}
