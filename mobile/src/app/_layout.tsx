import { I18nManager } from 'react-native';
import { Stack } from 'expo-router';
import { AppProviders } from '@/core/providers/AppProviders';

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

export default function RootLayout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}