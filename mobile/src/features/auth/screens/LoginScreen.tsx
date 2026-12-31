import { AppText as Text } from '@/shared/ui/AppText';
import { useState } from "react";
import {

  KeyboardAvoidingView,
  Platform,

  ScrollView,
  StatusBar,
  
  View,
} from "react-native";
import LoginForm from "../components/LoginForm";

import { Wallet } from "lucide-react-native";
import styles from "./LoginScreen.styles";
import { useLogin } from "../hooks/useLogin";
// const { loading, error, handleLogin } = useLogin();
const T = {
  brand: "وسيل",

  subtitle: "إدارة مالية أذكى، ومعاملاتك بكل وضوح",
  login: "تسجيل الدخول",

  loading: "جاري التحقق...",
  required: "يرجى إدخال البريد وكلمة المرور",
  footer: "نظام وسيل المالي",
};

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // const [loading, setLoading] = useState(false);
  // const [error, setError] = useState('');
  const { loading, error, handleLogin } = useLogin();

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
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

            <LoginForm
              email={email}
              password={password}
              loading={loading}
              error={error}
              onEmailChange={setEmail}
              onPasswordChange={setPassword}
              onSubmit={() => handleLogin(email, password)}
            />

            <Text style={styles.footer}>{T.footer}</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
