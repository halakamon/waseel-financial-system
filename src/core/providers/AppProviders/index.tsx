import type { ReactNode } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// أي Context جديد بتضيفيه لفّيه هون
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {children}
    </SafeAreaProvider>
  );
}
