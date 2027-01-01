import { requireOptionalNativeModule } from 'expo';

import type { SupportStore } from '@/domain/supportPurchase.ts';
import { inExpoGo } from '@/lib/expoGo';
import { log } from '@/lib/log';

import type { StorePort } from './storePort';

type IapPortModule = typeof import('./iapPort');

/** The native module expo-iap needs (added in app version 1.2.0). */
export const IAP_NATIVE_MODULE = 'ExpoIap';

const cache = new Map<SupportStore, StorePort | null>();

/**
 * D92: this phone's store, loaded the first time it's needed, never at app start. Null when this
 * app can't take real payments: Expo Go, or an older development build made before the payment
 * module was added. Loading expo-iap without its native module would throw, so it is loaded only
 * when the module is there; the Support card then stays hidden. A plain require
 * (eslint.config.js): Jest can't run import().
 */
export function loadStorePort(store: SupportStore): StorePort | null {
  const known = cache.get(store);
  if (known !== undefined) return known;
  let port: StorePort | null = null;
  if (inExpoGo()) {
    port = null;
  } else if (requireOptionalNativeModule(IAP_NATIVE_MODULE) === null) {
    log.warn(
      'Real payments are off: this build has no native module ExpoIap. ' +
        'Make a new development build (eas build --profile development).',
    );
  } else {
    try {
      port = (require('./iapPort') as IapPortModule).iapPort(store);
    } catch {
      log.warn('Real payments are off: the payment module could not be loaded.');
    }
  }
  cache.set(store, port);
  return port;
}

/** Tests only: forget the loaded store. */
export function resetStorePortForTests(): void {
  cache.clear();
}
