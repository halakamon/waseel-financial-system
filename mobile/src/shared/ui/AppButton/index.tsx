import { Pressable, Text } from 'react-native';
import { styles } from './styles';

type Props = { title: string; onPress: () => void; disabled?: boolean };

export function AppButton({ title, onPress, disabled }: Props) {
  return (
    <Pressable style={[styles.button, disabled && styles.disabled]} onPress={onPress} disabled={disabled}>
      <Text style={styles.label}>{title}</Text>
      
    </Pressable>
  );
}
