import Storage from 'expo-sqlite/kv-store';
import type { PersistStorage, StorageValue } from 'zustand/middleware';

import { log } from '@/lib/log';

import type { KeyValue } from './keyValue';

/** The phone's key-value store: a small SQLite database that works in Expo Go (D31). */
export const deviceKeyValue: KeyValue = Storage;

/**
 * The storage adapter for Zustand `persist`: JSON in a key-value store. A read that fails (a
 * damaged file) counts as "nothing saved", so the app starts with defaults instead of hanging at
 * the splash screen (D43). The stores check what they read with Zod in `merge`.
 */
export function jsonStorage<S>(kv: KeyValue): PersistStorage<S> {
  return {
    async getItem(name) {
      try {
        const text = await kv.getItem(name);
        return text === null ? null : (JSON.parse(text) as StorageValue<S>);
      } catch {
        log.warn(`Saved "${name}" could not be read; starting with defaults (D43)`);
        return null;
      }
    },
    async setItem(name, value) {
      try {
        await kv.setItem(name, JSON.stringify(value));
      } catch {
        log.warn(`Saving "${name}" failed`);
      }
    },
    async removeItem(name) {
      await kv.removeItem(name);
    },
  };
}
