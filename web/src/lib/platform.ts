'use client';

import {
  createAuthStore,
  createPreferencesStore,
  createReferenceStore,
  createWaseelApi,
  memoryStorage,
  type SharedStorageAdapter,
} from '@shared';

const browserStorage: SharedStorageAdapter =
  typeof window !== 'undefined' ? window.localStorage : memoryStorage;

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';

export const useAuthStore = createAuthStore(browserStorage, 'waseel-web-auth');
export const usePreferencesStore = createPreferencesStore(browserStorage, 'waseel-web-prefs');

export const waseelApi = createWaseelApi({
  baseUrl: API_BASE_URL,
  fetchCache: 'no-store',
  getAccessToken: () => useAuthStore.getState().accessToken,
  getRefreshToken: () => useAuthStore.getState().refreshToken,
  onTokensRefreshed: (tokens) => useAuthStore.getState().setTokens(tokens),
  onSessionExpired: () => {
    useAuthStore.getState().clearSession();
    useReferenceStore.getState().reset();
  },
});

export const useReferenceStore = createReferenceStore(
  waseelApi,
  browserStorage,
  'waseel-web-reference',
);