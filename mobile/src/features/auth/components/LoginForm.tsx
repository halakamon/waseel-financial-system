import { AppText as Text } from '@/shared/ui/AppText';
import {
  ActivityIndicator,
  Pressable,
  TextInput,
  View,
} from 'react-native';
import styles from '../screens/LoginScreen.styles';
import { ShieldCheck } from 'lucide-react-native';
import { colors } from '../../../constants/colors';

type Props = {
  email: string;
  password: string;
  loading: boolean;
  error: string;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: () => void;
};

const T = {
  title: 'مرحباً بك في وسيل',
  description: 'أدخل بياناتك للوصول إلى حسابك',
  email: 'البريد الإلكتروني',
  emailPlaceholder: 'اكتب بريدك الإلكتروني',
  password: 'كلمة المرور',
  passwordPlaceholder: 'اكتب كلمة المرور',
  submit: 'دخول إلى الحساب',
};

export default function LoginForm({
  email,
  password,
  loading,
  error,
  onEmailChange,
  onPasswordChange,
  onSubmit,
}: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.title}>{T.title}</Text>
        <Text style={styles.description}>{T.description}</Text>
    <View style={styles.security}>
  <ShieldCheck size={17} color={colors.security} />
  <Text style={styles.securityText}>اتصال آمن ومحمي</Text>
</View>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{T.email}</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={onEmailChange}
          placeholder={T.emailPlaceholder}
          placeholderTextColor={colors.placeholder}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          textAlign="right"
          editable={!loading}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{T.password}</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={onPasswordChange}
          placeholder={T.passwordPlaceholder}
          placeholderTextColor={colors.placeholder}
          secureTextEntry
          textAlign="left"
          editable={!loading}
          onSubmitEditing={onSubmit}
        />
      </View>

      {!!error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <Pressable
        style={({ pressed }) => [
          styles.button,
          pressed && !loading && styles.buttonPressed,
          loading && styles.buttonDisabled,
        ]}
        onPress={onSubmit}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <Text style={styles.buttonText}>{T.submit}</Text>
        )}
      </Pressable>
    </View>
  );
}

