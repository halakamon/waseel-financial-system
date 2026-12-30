import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { AuthenticatedUser, PermissionCode, TokenPair } from '../types';
import type { SharedStorageAdapter } from './storage';

export interface AuthState {
  user: AuthenticatedUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  hasHydrated: boolean;
  setSession: (payload: TokenPair & { user: AuthenticatedUser }) => void;
  setTokens: (tokens: TokenPair) => void;
  setUser: (user: AuthenticatedUser | null) => void;
  clearSession: () => void;
  setHydrated: (hydrated: boolean) => void;
  hasPermission: (code: PermissionCode) => boolean;
}

export function createAuthStore(storage: SharedStorageAdapter, name = 'waseel-auth') {
  return create<AuthState>()(
    persist(
      (set, get) => ({
        user: null,
        accessToken: null,
        refreshToken: null,
        hasHydrated: false,

        setSession: ({ accessToken, refreshToken, user }) =>
          set({ accessToken, refreshToken, user }),

        setTokens: ({ accessToken, refreshToken }) =>
          set({ accessToken, refreshToken }),

        setUser: (user) => set({ user }),

        clearSession: () =>
          set({ user: null, accessToken: null, refreshToken: null }),

        setHydrated: (hasHydrated) => set({ hasHydrated }),

        hasPermission: (code) => {
          const user = get().user;
          return Boolean(user?.permissions.includes(code));
        },
      }),
      {
        name,
        storage: createJSONStorage(() => storage),
        partialize: (state) => ({
          user: state.user,
          accessToken: state.accessToken,
          refreshToken: state.refreshToken,
        }),
        onRehydrateStorage: () => (state) => {
          state?.setHydrated(true);
        },
      },
    ),
  );
}

export type AuthStoreHook = ReturnType<typeof createAuthStore>;