import Constants from 'expo-constants';
import { Linking } from 'react-native';

import { HEROES_GOOGLE_ID } from '@/domain/heroesBilling.ts';
import { GOOGLE_SUBSCRIPTION_ID, type SupportStore } from '@/domain/supportPurchase.ts';

/** D92: each store's own subscriptions page, where a plan is changed or cancelled. */
export const MANAGE_URLS: Record<SupportStore, string> = {
  google: 'https://play.google.com/store/account/subscriptions',
  apple: 'https://apps.apple.com/account/subscriptions',
};

/**
 * "Manage or cancel": opens the subscriptions page of the store the plan was bought in, as a
 * normal web link. False if the phone couldn't open it (the screen then says so).
 */
export async function openManagePage(store: SupportStore): Promise<boolean> {
  try {
    await Linking.openURL(MANAGE_URLS[store]);
    return true;
  } catch {
    return false;
  }
}

/** Google Play's subscription page for our plan; the App Store's on the web (other phones). */
export function manageUrl(store: SupportStore): string {
  const pkg = Constants.expoConfig?.android?.package ?? '';
  return store === 'google'
    ? `${MANAGE_URLS.google}?sku=${GOOGLE_SUBSCRIPTION_ID}&package=${encodeURIComponent(pkg)}`
    : MANAGE_URLS.apple;
}

/** D108: the store page for the Bible Heroes plan (also for a plan bought in the other store). */
export function heroesManageUrl(store: SupportStore): string {
  const pkg = Constants.expoConfig?.android?.package ?? '';
  return store === 'google'
    ? `${MANAGE_URLS.google}?sku=${HEROES_GOOGLE_ID}&package=${encodeURIComponent(pkg)}`
    : MANAGE_URLS.apple;
}
