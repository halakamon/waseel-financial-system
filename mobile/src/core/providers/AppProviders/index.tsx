import { useEffect, type ReactNode } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { authStore, referenceStore, useAuthStore } from '@/core/api';

function ApiBootstrap() {
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const accessToken = useAuthStore((state) => state.accessToken);

  useEffect(() => {
    if (hasHydrated && accessToken) {
      void referenceStore.getState().refreshAll();
    }
  }, [hasHydrated, accessToken]);

  useEffect(() => {
    const unsubscribe = authStore.persist.onFinishHydration(() => {
      const token = authStore.getState().accessToken;
      if (token) {
        void referenceStore.getState().refreshAll(true);
      }
    });

    return unsubscribe;
  }, []);

  return null;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <ApiBootstrap />
      {children}
    </SafeAreaProvider>
  );
}