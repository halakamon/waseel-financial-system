import { TouchableOpacity, View } from 'react-native';
import { ArrowRight, Bell } from 'lucide-react-native';
import { AppText } from '@/shared/ui/AppText';
import { colors } from '@/constants/colors';
import { logInfo } from '@/core/logging/logger';
import { styles } from './styles';

type Props = {
  title?: string;
  subtitle?: string;
  userName?: string;
  onBack?: () => void;
  onNotificationsPress?: () => void;
};

export function AppBar({
  title,
  subtitle,
  userName,
  onBack,
  onNotificationsPress,
}: Props) {
  // Home variant
  if (userName !== undefined) {
    return (
      <View style={styles.homeBar}>
        <View style={styles.profile}>
          <View style={styles.avatar}>
            <AppText style={styles.avatarText}>
              {userName.trim().charAt(0)}
            </AppText>
          </View>

          <AppText style={styles.userName}>{userName}</AppText>
        </View>

        {onNotificationsPress && (
          <TouchableOpacity
            style={styles.notification}
            onPress={() => {
              logInfo('HOME.NOTIFICATIONS.PRESS');
              onNotificationsPress();
            }}
            activeOpacity={0.75}
          >
            <Bell size={21} color={colors.text} />
            <View style={styles.notificationDot} />
          </TouchableOpacity>
        )}
      </View>
    );
  }

  // Internal screen variant
  return (
    <View style={styles.screenBar}>
      {onBack && (
        <TouchableOpacity
          style={styles.backButton}
          onPress={onBack}
          activeOpacity={0.7}
        >
          <ArrowRight size={21} color={colors.text} />
        </TouchableOpacity>
      )}

      <View style={styles.titleContainer}>
        {!!title && <AppText style={styles.title}>{title}</AppText>}
        {!!subtitle && <AppText style={styles.subtitle}>{subtitle}</AppText>}
      </View>

      {onNotificationsPress && (
        <TouchableOpacity
          style={styles.notification}
          onPress={onNotificationsPress}
          activeOpacity={0.75}
        >
          <Bell size={21} color={colors.text} />
        </TouchableOpacity>
      )}
    </View>
  );
}