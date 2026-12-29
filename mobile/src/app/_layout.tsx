import { Stack } from 'expo-router';
import { AppProviders } from '@/core/providers/AppProviders';

// أول ملف بيشتغل: بيلف كل الشاشات بالـ providers
export default function RootLayout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ headerShown: false }} />
    </AppProviders>
  );
}
