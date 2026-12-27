import { isRunningInExpoGo } from 'expo';

/**
 * True inside the Expo Go app. Expo Go has only Expo's own native modules, and it signs things as
 * Expo Go, not as Bible Steps, so sign-in and push are off there (D94).
 */
export function inExpoGo(): boolean {
  return isRunningInExpoGo();
}
