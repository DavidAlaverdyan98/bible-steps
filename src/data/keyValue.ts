/** The few calls the saved stores need from a key-value store. */
export type KeyValue = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

/** An in-memory store: Jest uses it in place of SQLite; tests can read and seed it. */
export function memoryKeyValue(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => Promise.resolve(data.get(key) ?? null),
    setItem: (key: string, value: string) => {
      data.set(key, value);
      return Promise.resolve();
    },
    removeItem: (key: string) => {
      data.delete(key);
      return Promise.resolve();
    },
    /** What is stored now, for tests. */
    snapshot: () => Object.fromEntries(data),
  } satisfies KeyValue & { snapshot: () => Record<string, string> };
}
