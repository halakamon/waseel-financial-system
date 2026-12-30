import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { ShieldCheck, Wallet } from 'lucide-react-native';
import { api, authStore } from '@/core/api';

const T = {
  brand: '\u0648\u0633\u064a\u0644',
  title: '\u0645\u0631\u062d\u0628\u0627\u064b \u0628\u0643 \u0641\u064a \u0648\u0633\u064a\u0644',
  subtitle: '\u0625\u062f\u0627\u0631\u0629 \u0645\u0627\u0644\u064a\u0629 \u0623\u0630\u0643\u0649\u060c \u0648\u0645\u0639\u0627\u0645\u0644\u0627\u062a\u0643 \u0628\u0643\u0644 \u0648\u0636\u0648\u062d',
  login: '\u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u062f\u062e\u0648\u0644',
  description: '\u0623\u062f\u062e\u0644 \u0628\u064a\u0627\u0646\u0627\u062a\u0643 \u0644\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \u062d\u0633\u0627\u0628\u0643',
  email: '\u0627\u0644\u0628\u0631\u064a\u062f \u0627\u0644\u0625\u0644\u0643\u062a\u0631\u0648\u0646\u064a',
  emailPlaceholder: '\u0627\u0643\u062a\u0628 \u0628\u0631\u064a\u062f\u0643 \u0627\u0644\u0625\u0644\u0643\u062a\u0631\u0648\u0646\u064a',
  password: '\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631',
  passwordPlaceholder: '\u0627\u0643\u062a\u0628 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631',
  submit: '\u062f\u062e\u0648\u0644 \u0625\u0644\u0649 \u0627\u0644\u062d\u0633\u0627\u0628',
  loading: '\u062c\u0627\u0631\u064a \u0627\u0644\u062a\u062d\u0642\u0642...',
  required: '\u064a\u0631\u062c\u0649 \u0625\u062f\u062e\u0627\u0644 \u0627\u0644\u0628\u0631\u064a\u062f \u0648\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631',
  footer: '\u0646\u0638\u0627\u0645 \u0648\u0633\u064a\u0644 \u0627\u0644\u0645\u0627\u0644\u064a',
  secure: '\u0627\u062a\u0635\u0627\u0644 \u0622\u0645\u0646 \u0648\u0645\u062d\u0645\u064a',
};

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin() {
    if (!email.trim() || !password) {
      setError(T.required);
      return;
    }

    try {
      setLoading(true);
      setError('');

      const result = await api.auth.login({
        email: email.trim(),
        password,
      });

      authStore.getState().setTokens(result);

      if (result.user) {
        authStore.getState().setUser(result.user);
      }

      router.replace('/');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '\u062a\u0639\u0630\u0631 \u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u062f\u062e\u0648\u0644\u060c \u062d\u0627\u0648\u0644 \u0645\u062c\u062f\u062f\u0627\u064b'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            <View style={styles.brandArea}>
              <View style={styles.logo}>
                <Wallet size={38} color="#FFFFFF" strokeWidth={1.8} />
              </View>

              <Text style={styles.brand}>{T.brand}</Text>
              <Text style={styles.tagline}>{T.subtitle}</Text>
            </View>

            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.title}>{T.title}</Text>
                <Text style={styles.description}>{T.description}</Text>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>{T.email}</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={setEmail}
                  placeholder={T.emailPlaceholder}
                  placeholderTextColor="#A1AAB8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  textAlign="left"
                  editable={!loading}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>{T.password}</Text>
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  placeholder={T.passwordPlaceholder}
                  placeholderTextColor="#A1AAB8"
                  secureTextEntry
                  textAlign="right"
                  editable={!loading}
                  onSubmitEditing={handleLogin}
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
                onPress={handleLogin}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.buttonText}>{T.submit}</Text>
                )}
              </Pressable>

              <View style={styles.security}>
                <ShieldCheck size={17} color="#27836B" />
                <Text style={styles.securityText}>{T.secure}</Text>
              </View>
            </View>

            <Text style={styles.footer}>{T.footer}</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F3F6FB',
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 35,
  },
  content: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  brandArea: {
    alignItems: 'center',
    marginBottom: 34,
  },
  logo: {
    width: 76,
    height: 76,
    borderRadius: 23,
    backgroundColor: '#173B67',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 13,
    elevation: 5,
  },
  brand: {
    fontSize: 29,
    fontWeight: '800',
    color: '#173B67',
    textAlign: 'center',
  },
  tagline: {
    fontSize: 13,
    color: '#7B8798',
    textAlign: 'center',
    marginTop: 7,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 25,
    borderWidth: 1,
    borderColor: '#E9EDF3',
    elevation: 4,
    shadowColor: '#173B67',
    shadowOpacity: 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 7 },
  },
  cardHeader: {
    marginBottom: 27,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    color: '#172F50',
    textAlign: 'right',
  },
  description: {
    fontSize: 13,
    color: '#8792A1',
    textAlign: 'right',
    marginTop: 9,
  },
  field: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: '#34445A',
    textAlign: 'right',
    marginBottom: 9,
  },
  input: {
    height: 55,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DDE4ED',
    backgroundColor: '#FAFBFD',
    paddingHorizontal: 15,
    color: '#203650',
    fontSize: 15,
  },
  errorBox: {
    backgroundColor: '#FFF1F0',
    borderWidth: 1,
    borderColor: '#F5D0CC',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
    color: '#B33A32',
    fontSize: 13,
    textAlign: 'right',
  },
  button: {
    height: 55,
    backgroundColor: '#173B67',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5,
  },
  buttonPressed: {
    backgroundColor: '#244F7F',
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  security: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    marginTop: 22,
  },
  securityText: {
    color: '#718092',
    fontSize: 12,
  },
  footer: {
    textAlign: 'center',
    color: '#929DAC',
    fontSize: 12,
    marginTop: 28,
  },
});