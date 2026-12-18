import { create } from 'zustand';
import Storage from 'expo-sqlite/kv-store';
import type { PersistStorage, StorageValue } from 'zustand/middleware';

import { log } from '@/lib/log';

import type { KeyValue } from './keyValue';

/** One persisted progress key. Serialize writes and keep only the latest failed
 * snapshot for Retry. Disk status lives outside persist so it cannot trigger a write. */
export function progressWriter(kv: KeyValue) {
  let tail: Promise<void> | null = null;
  let latest: { key: string; text: string } | null = null;
  const disk = create(() => ({
    failed: false,
    retry: async (): Promise<void> => {
      if (latest && disk.getState().failed) await write(latest.key, latest.text);
    },
  }));

  function write(key: string, text: string): Promise<void> {
    const snapshot = { key, text };
    latest = snapshot;
    const save = async () => {
      try {
        await kv.setItem(key, text);
        if (latest === snapshot) {
          latest = null;
          if (disk.getState().failed) disk.setState({ failed: false });
        }
      } catch {
        if (latest === snapshot) disk.setState({ failed: true });
      }
    };
    const pending = tail ? tail.then(save) : save();
    tail = pending;
    void pending.then(() => {
      if (tail === pending) tail = null;
    });
    return pending;
  }

  return {
    disk,
    storage: {
      getItem: (key: string) => kv.getItem(key),
      setItem: write,
      removeItem: (key: string) => kv.removeItem(key),
    },
  };
}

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
