import { Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '@/i18n';
import { AppBar } from '@/shared/ui/AppBar';
import { AppCard } from '@/shared/ui/AppCard';
import { styles } from './styles';

export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <AppBar title={t('tabs.home')} />
      <AppCard>
        <Text style={styles.text}>{t('common.welcome')}</Text>
      </AppCard>
    </SafeAreaView>
  );
}
