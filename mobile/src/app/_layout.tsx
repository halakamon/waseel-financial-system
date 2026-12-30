import { useEffect } from 'react';
import { I18nManager } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { AppProviders } from '@/core/providers/AppProviders';
import { useAuthStore } from '@/core/api';

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

function AuthGuard() {
  const router = useRouter();
  const segments = useSegments();

  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const accessToken = useAuthStore((state) => state.accessToken);

  useEffect(() => {
    if (!hasHydrated) return;

    const onLoginScreen = segments[0] === 'login';

    if (!accessToken && !onLoginScreen) {
      router.replace('/login');
    } else if (accessToken && onLoginScreen) {
      router.replace('/');
    }
  }, [hasHydrated, accessToken, segments, router]);

  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  return (
    <AppProviders>
      <AuthGuard />
    </AppProviders>
  );
}