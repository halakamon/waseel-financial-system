import type { StateStorage } from 'zustand/middleware';

export type SharedStorageAdapter = StateStorage;

export const memoryStorage: SharedStorageAdapter = (() => {
  const store = new Map<string, string>();
  return {
    getItem: (name) => store.get(name) ?? null,
    setItem: (name, value) => {
      store.set(name, value);
    },
    removeItem: (name) => {
      store.delete(name);
    },
  };
})();