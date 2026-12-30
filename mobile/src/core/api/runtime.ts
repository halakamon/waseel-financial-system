import AsyncStorage from '@react-native-async-storage/async-storage';
import { createWaseelApi } from '../../../../shared/api';
import { createAuthStore } from '../../../../shared/stores/auth.store';
import { createReferenceStore } from '../../../../shared/stores/reference.store';
import { logInfo, logWarn } from '@/core/logging/logger';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL;

if (!API_BASE_URL) {
  throw new Error('[WASEEL CONFIG] EXPO_PUBLIC_API_BASE_URL is missing');
}

logInfo('API.RUNTIME.INITIALIZING');

export const authStore = createAuthStore(AsyncStorage);

export const api = createWaseelApi({
  baseUrl: API_BASE_URL,

  getAccessToken: () => authStore.getState().accessToken,
  getRefreshToken: () => authStore.getState().refreshToken,

  onTokensRefreshed: (tokens) => {
    logInfo('AUTH.TOKENS.REFRESHED');
    authStore.getState().setTokens(tokens);
  },

  onSessionExpired: () => {
    logWarn('AUTH.SESSION.EXPIRED');
    authStore.getState().clearSession();
  },

  timeoutMs: 20000,
});

export const referenceStore = createReferenceStore(api, AsyncStorage);

export const useAuthStore = authStore;
export const useReferenceStore = referenceStore;

logInfo('API.RUNTIME.INITIALIZED');
