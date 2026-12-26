import type { ContentChannel } from '@/config/parseEnv';

/* Empty twin bundled by Metro on preview and production channels (D95,
   scripts/metro-dev-content.js). Must not contain the switch's marker. */

export function allLevelsAllowed(_isDev: boolean, _channel: ContentChannel): boolean {
  return false;
}

export function useShowAllLevels(): boolean {
  return false;
}

export function AllLevelsSwitch() {
  return null;
}
