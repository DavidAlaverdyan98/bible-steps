import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

// Imported for its side effect: a wrong EXPO_PUBLIC_* value stops the app at startup (D27).
import '@/config/env';
import { initI18n } from '@/i18n';
import { useHydrated } from '@/state/hydration';
import { followSavedLanguage } from '@/state/language';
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

  if (!ready) return null;
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      />
    </>
  );
}
