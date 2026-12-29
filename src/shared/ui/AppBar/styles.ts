import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';

export const styles = StyleSheet.create({
  bar: { padding: theme.spacing.md, alignItems: 'center' },
  title: { ...theme.typography.title, color: theme.colors.text },
});
