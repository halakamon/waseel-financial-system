import { api, authStore } from '@/core/api';
import { logError, logInfo, logWarn } from '@/core/logging/logger';
import { useState } from 'react';
import { router } from '../../../../.expo/types/router';
// import { useLogin } from '../hooks/useLogin';

export function useLogin() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(email: string, password: string) {
    const startedAt = Date.now();

    logInfo('AUTH.LOGIN.START', {
      emailProvided: Boolean(email.trim()),
      passwordProvided: Boolean(password),
    });

    if (!email.trim() || !password) {
      logWarn('AUTH.LOGIN.VALIDATION_FAILED', {
        emailProvided: Boolean(email.trim()),
        passwordProvided: Boolean(password),
      });
      setError('يرجى إدخال البريد وكلمة المرور');
      return;
    }

    try {
      setLoading(true);
      setError('');

      logInfo('AUTH.LOGIN.REQUEST_START');

      const result = await api.auth.login({
        email: email.trim(),
        password,
      });

      logInfo('AUTH.LOGIN.REQUEST_SUCCESS', {
        durationMs: Date.now() - startedAt,
        userReturned: Boolean(result.user),
        accessTokenReturned: Boolean(result.accessToken),
        refreshTokenReturned: Boolean(result.refreshToken),
      });

      authStore.getState().setTokens(result);
      logInfo('AUTH.LOGIN.TOKENS_STORED');

      if (result.user) {
        authStore.getState().setUser(result.user);
        logInfo('AUTH.LOGIN.USER_STORED');
      }

      logInfo('AUTH.LOGIN.NAVIGATION_START');
      router.replace('/');
    } catch (err) {
      logError('AUTH.LOGIN.FAILED', err, {
        durationMs: Date.now() - startedAt,
      });

      setError(
        err instanceof Error
          ? err.message
          : 'حدث خطأ أثناء تسجيل الدخول',
      );
    } finally {
      setLoading(false);
      logInfo('AUTH.LOGIN.FINISHED', {
        durationMs: Date.now() - startedAt,
      });
    }
  }

  return { loading, error, handleLogin };
}