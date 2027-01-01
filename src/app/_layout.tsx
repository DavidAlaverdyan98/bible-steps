import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

// Imported for its side effect: a wrong EXPO_PUBLIC_* value stops the app at startup (D27).
import '@/config/env';
import { startPacks } from '@/data/appPacks';
import { startReminders } from '@/data/appReminders';
import { accountDeps, startSyncTriggers, syncAccount } from '@/features/account/appAccount';
import { checkAccountAtStart, followProfileChanges } from '@/features/account/upkeep';
import { followSocialSounds } from '@/features/friends/socialSounds';
import { followAccountForFriends } from '@/features/friends/appFriends';
import { appPushDeps, followSignInForPush } from '@/features/push/appPush';
import { refreshPushToken } from '@/features/push/pushFlow';
import { followServerCourses } from '@/features/courses/courseFlow';
import { HeroStreakBridge } from '@/features/hero/HeroStreakBridge';
import { SupportLampProvider } from '@/features/support/SupportLampProvider';
import { SupportPaymentsBoot } from '@/features/support/SupportPaymentsBoot';
import { HeroesBoot } from '@/features/heroes/HeroesBoot';
import { initI18n } from '@/i18n';
import { useHydrated } from '@/state/hydration';
import { followSavedLanguage } from '@/state/language';
import { useNotificationTaps } from '@/lib/notifications';
import { useSettings } from '@/state/settings';
import { prepareSounds, stopSounds } from '@/lib/sounds';
import { useAppFonts } from '@/ui/fonts';
import { SheetHost } from '@/ui/SheetHost';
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

  // D37: load the sound effects once, after startup has painted.
  useEffect(() => {
    if (!ready) return;
    prepareSounds();
    return useSettings.subscribe((s, before) => {
      if (before.soundEffects && !s.soundEffects) stopSounds();
    });
  }, [ready]);

  // R22, R24: downloaded lesson packs, with or without an account.
  useEffect(() => (ready ? startPacks() : undefined), [ready]);

  // R21: gentle reminders, kept in step with the goal and the settings; a tap opens Home.
  // R40: a tapped challenge notification opens that challenge.
  useEffect(() => {
    if (!ready) return;
    return startReminders(() => {
      const deps = accountDeps();
      if (deps) void syncAccount(deps);
    });
  }, [ready]);
  useNotificationTaps();

  // Signed in: check the session and the terms version, send what waits, follow goal changes,
  // and sync when a lesson ends, the app comes to the front or the network comes back.
  useEffect(() => {
    const deps = ready ? accountDeps() : null;
    if (!deps) return;
    // R40: once the account is checked, a changed push token is saved again (D79).
    void checkAccountAtStart(deps).then(() => {
      const push = appPushDeps();
      if (push) void refreshPushToken(push);
    });
    const stopProfile = followProfileChanges(deps);
    const stopCourses = followServerCourses(deps);
    const stopSync = startSyncTriggers(deps);
    // Another account, or none: forget the friends list and the saved invite (D59, D77).
    const stopFriends = followAccountForFriends();
    const stopSocialSounds = followSocialSounds();
    const stopPush = followSignInForPush();
    return () => {
      stopProfile();
      stopCourses();
      stopSync();
      stopFriends();
      stopSocialSounds();
      stopPush();
    };
  }, [ready]);

  if (!ready) return null;
  return (
    <HeroStreakBridge>
      <SupportLampProvider>
        <SupportPaymentsBoot />
        <HeroesBoot />
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <SheetHost>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
            }}
          />
        </SheetHost>
      </SupportLampProvider>
    </HeroStreakBridge>
  );
}
