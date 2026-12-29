import { StyleSheet } from 'react-native';
import { theme } from '@/constants/theme';

export const styles = StyleSheet.create({
  button: { backgroundColor: theme.colors.primary, padding: theme.spacing.md, borderRadius: theme.radius.md, alignItems: 'center' },
  disabled: { opacity: 0.5 },
  label: { ...theme.typography.body, color: theme.colors.onPrimary },
});
