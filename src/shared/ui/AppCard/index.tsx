import type { ReactNode } from 'react';
import { View } from 'react-native';
import { styles } from './styles';

export function AppCard({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}
