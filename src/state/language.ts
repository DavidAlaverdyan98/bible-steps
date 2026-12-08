import { setUiLanguage } from '@/i18n';
import { log } from '@/lib/log';

import { useSettings } from './settings';

/**
 * Keeps i18next on the language saved in settings (R1). Also fires when saved settings load, so
 * the first screen after the splash is already in the chosen language. Returns the unsubscribe.
 */
export function followSavedLanguage(): () => void {
  return useSettings.subscribe((state, previous) => {
    if (state.uiLanguage && state.uiLanguage !== previous.uiLanguage) {
      try {
        setUiLanguage(state.uiLanguage);
      } catch {
        log.warn('Switching the app language failed');
      }
    }
  });
}
