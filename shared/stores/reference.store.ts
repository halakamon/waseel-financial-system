import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { WaseelApi } from '../api';
import type { Currency, ExchangeRate, Party } from '../types';
import type { SharedStorageAdapter } from './storage';

export interface ReferenceState {
  currencies: Currency[];
  latestRates: ExchangeRate[];
  parties: Party[];
  lastFetchedAt: number | null;
  isLoading: boolean;
  error: string | null;
  hasHydrated: boolean;
  refreshAll: (force?: boolean) => Promise<void>;
  refreshParties: () => Promise<void>;
  refreshRates: () => Promise<void>;
  reset: () => void;
  setHydrated: (hydrated: boolean) => void;
}

const STALE_AFTER_MS = 60_000;

export function createReferenceStore(
  api: WaseelApi,
  storage: SharedStorageAdapter,
  name = 'waseel-reference',
) {
  return create<ReferenceState>()(
    persist(
      (set, get) => ({
        currencies: [],
        latestRates: [],
        parties: [],
        lastFetchedAt: null,
        isLoading: false,
        error: null,
        hasHydrated: false,

        refreshAll: async (force = false) => {
          const { lastFetchedAt, isLoading } = get();
          if (isLoading) return;
          if (!force && lastFetchedAt && Date.now() - lastFetchedAt < STALE_AFTER_MS) {
            return;
          }

          set({ isLoading: true, error: null });
          try {
            const [currencies, latestRates, partiesPage] = await Promise.all([
              api.currencies.list(true),
              api.currencies.getLatestRates(),
              api.parties.list({ page: 1, limit: 100, isActive: true }),
            ]);
            set({
              currencies,
              latestRates,
              parties: partiesPage.items,
              lastFetchedAt: Date.now(),
              isLoading: false,
            });
          } catch (err) {
            set({
              error: err instanceof Error ? err.message : 'تعذر تحميل البيانات المرجعية',
              isLoading: false,
            });
          }
        },

        refreshParties: async () => {
          const partiesPage = await api.parties.list({ page: 1, limit: 100, isActive: true });
          set({ parties: partiesPage.items, lastFetchedAt: Date.now() });
        },

        refreshRates: async () => {
          const [currencies, latestRates] = await Promise.all([
            api.currencies.list(true),
            api.currencies.getLatestRates(),
          ]);
          set({ currencies, latestRates, lastFetchedAt: Date.now() });
        },

        reset: () =>
          set({
            currencies: [],
            latestRates: [],
            parties: [],
            lastFetchedAt: null,
            error: null,
          }),

        setHydrated: (hasHydrated) => set({ hasHydrated }),
      }),
      {
        name,
        storage: createJSONStorage(() => storage),
        partialize: (state) => ({
          currencies: state.currencies,
          latestRates: state.latestRates,
          parties: state.parties,
          lastFetchedAt: state.lastFetchedAt,
        }),
        onRehydrateStorage: () => (state) => {
          state?.setHydrated(true);
        },
      },
    ),
  );
}

export type ReferenceStoreHook = ReturnType<typeof createReferenceStore>;