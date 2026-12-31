
import '@/core/rtl';
import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useFonts } from 'expo-font';
import {
  Cairo_400Regular,
  Cairo_500Medium,
  Cairo_600SemiBold,
  Cairo_700Bold,
  Cairo_800ExtraBold,
} from '@expo-google-fonts/cairo';
import { AppProviders } from '@/core/providers/AppProviders';
import { useAuthStore } from '@/core/api';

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
  const [fontsLoaded] = useFonts({
    Cairo_400Regular,
    Cairo_500Medium,
    Cairo_600SemiBold,
    Cairo_700Bold,
    Cairo_800ExtraBold,
  });

  if (!fontsLoaded) return null;

  return (
    <AppProviders>
      <AuthGuard />
    </AppProviders>
  );
}
