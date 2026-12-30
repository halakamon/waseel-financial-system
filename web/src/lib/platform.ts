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

function resolveApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';
  if (typeof window === 'undefined') return configured;

  try {
    const url = new URL(configured);
    const isLocalConfig = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    const browserHost = window.location.hostname;
    const isBrowserLocal = browserHost === 'localhost' || browserHost === '127.0.0.1';

    if (isLocalConfig && !isBrowserLocal) {
      url.hostname = browserHost;
      return url.toString().replace(/\/+$/, '');
    }
  } catch {
    // Keep configured value as-is for relative or non-standard URLs
  }

  return configured;
}

export const API_BASE_URL = resolveApiBaseUrl();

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