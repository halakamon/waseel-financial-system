import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Locale } from '../types';
import type { SharedStorageAdapter } from './storage';

export interface PreferencesState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLocale: () => void;
}

export function createPreferencesStore(
  storage: SharedStorageAdapter,
  name = 'waseel-preferences',
) {
  return create<PreferencesState>()(
    persist(
      (set, get) => ({
        locale: 'ar',
        setLocale: (locale) => set({ locale }),
        toggleLocale: () => set({ locale: get().locale === 'ar' ? 'en' : 'ar' }),
      }),
      {
        name,
        storage: createJSONStorage(() => storage),
      },
    ),
  );
}

export type PreferencesStoreHook = ReturnType<typeof createPreferencesStore>;