import AsyncStorage from '@react-native-async-storage/async-storage';
import { createWaseelApi } from '../../../../shared/api';
import { createAuthStore } from '../../../../shared/stores/auth.store';
import { createReferenceStore } from '../../../../shared/stores/reference.store';

const API_BASE_URL = 'http://192.168.1.100:3000/api';

console.log('[WASEEL APP] Initializing API runtime');
console.log('[WASEEL APP] API base URL:', API_BASE_URL);

export const authStore = createAuthStore(AsyncStorage);

export const api = createWaseelApi({
  baseUrl: API_BASE_URL,

  getAccessToken: () => authStore.getState().accessToken,
  getRefreshToken: () => authStore.getState().refreshToken,

  onTokensRefreshed: (tokens) => {
    console.log('[WASEEL AUTH] Tokens refreshed successfully');
    authStore.getState().setTokens(tokens);
  },

  onSessionExpired: () => {
    console.warn('[WASEEL AUTH] Session expired; clearing local session');
    authStore.getState().clearSession();
  },

  timeoutMs: 20000,
});

export const referenceStore = createReferenceStore(api, AsyncStorage);

export const useAuthStore = authStore;
export const useReferenceStore = referenceStore;

console.log('[WASEEL APP] API runtime initialized');