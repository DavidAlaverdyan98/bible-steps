import { Linking } from 'react-native';

import type { SupportStore } from '@/domain/supportPurchase.ts';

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
