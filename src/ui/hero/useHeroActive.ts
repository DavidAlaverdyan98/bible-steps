import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Expo Router's focus, read from its context; outside a screen (component tests) it throws. */
export function useScreenInView(): boolean {
  try {
    return useIsFocused();
  } catch {
    return true;
  }
}

/**
 * Whether the hero should move: its screen is in view and the app is in the foreground. Outside a
 * screen (tests) it counts as in view.
 */
export function useHeroActive(): boolean {
  const focused = useScreenInView();
  const [foreground, setForeground] = useState(() => AppState.currentState !== 'background');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => sub.remove();
  }, []);

  return focused && foreground;
}
