import { Stack } from 'expo-router';

// Imported for its side effect: a wrong EXPO_PUBLIC_* value stops the app at startup (D27).
import '@/config/env';

export default function RootLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
