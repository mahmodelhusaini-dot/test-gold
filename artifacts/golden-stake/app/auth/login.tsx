import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { GoldButton } from "@/components/GoldButton";
import { GoldInput } from "@/components/GoldInput";
import { useAuth } from "@/contexts/AuthContext";

export default function LoginScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { login } = useAuth();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});

  function validate(): boolean {
    const newErrors: typeof errors = {};
    if (!username.trim()) newErrors.username = "اسم المستخدم مطلوب";
    if (!password) newErrors.password = "كلمة المرور مطلوبة";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleLogin() {
    if (!validate()) return;
    setLoading(true);
    try {
      const response = await fetch(`https://${process.env.EXPO_PUBLIC_DOMAIN}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: username.trim(), password }),
      });
      const data = await response.json() as { token?: string; refreshToken?: string; user?: Parameters<typeof login>[1]; error?: string };
      if (!response.ok) {
        if (Platform.OS === "web") {
          window.alert(data.error || "فشل تسجيل الدخول");
        } else {
          Alert.alert("خطأ", data.error || "فشل تسجيل الدخول");
        }
        return;
      }
      if (data.token && data.user) {
        await login(data.token, data.user, data.refreshToken);
        router.replace("/(tabs)");
      }
    } catch {
      if (Platform.OS === "web") {
        window.alert("فشل الاتصال بالخادم");
      } else {
        Alert.alert("خطأ", "فشل الاتصال بالخادم");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: Platform.OS === "web" ? 80 : insets.top + 20,
              paddingBottom: insets.bottom + 40,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.logoSection}>
            <Text style={[styles.logoText, { color: colors.gold }]}>
              Golden Stake
            </Text>
            <Text style={[styles.tagline, { color: colors.mutedForeground }]}>
              منصة الاستثمار الذهبي
            </Text>
            <Text style={[styles.subtitle, { color: colors.foreground }]}>
              أهلاً بعودتك
            </Text>
          </View>

          <View style={styles.form}>
            <GoldInput
              label="اسم المستخدم"
              placeholder="أدخل اسمك الكامل"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="words"
              error={errors.username}
              leftIcon={
                <Feather name="user" size={18} color={colors.mutedForeground} />
              }
            />

            <GoldInput
              label="كلمة المرور"
              placeholder="••••••••"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              error={errors.password}
              leftIcon={
                <Feather name="lock" size={18} color={colors.mutedForeground} />
              }
              rightIcon={
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                  <Feather
                    name={showPassword ? "eye-off" : "eye"}
                    size={18}
                    color={colors.mutedForeground}
                  />
                </TouchableOpacity>
              }
            />

            <TouchableOpacity
              onPress={() => router.push("/auth/forgot-password")}
              style={styles.forgotPassword}
            >
              <Text style={[styles.forgotText, { color: colors.gold }]}>
                نسيت كلمة المرور؟
              </Text>
            </TouchableOpacity>

            <GoldButton
              title="تسجيل الدخول"
              onPress={handleLogin}
              loading={loading}
            />

            <View style={styles.registerRow}>
              <Text style={[styles.registerText, { color: colors.mutedForeground }]}>
                ليس لديك حساب؟
              </Text>
              <TouchableOpacity onPress={() => router.push("/auth/register")}>
                <Text style={[styles.registerLink, { color: colors.gold }]}>
                  إنشاء حساب
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    justifyContent: "center",
  },
  logoSection: {
    alignItems: "center",
    marginBottom: 40,
    gap: 6,
  },
  logoText: {
    fontSize: 36,
    fontFamily: "Inter_700Bold",
    letterSpacing: 1,
  },
  tagline: {
    fontSize: 16,
    fontFamily: "Inter_400Regular",
  },
  subtitle: {
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    marginTop: 12,
  },
  form: {
    gap: 16,
  },
  forgotPassword: {
    alignSelf: "flex-end",
  },
  forgotText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  registerRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginTop: 8,
  },
  registerText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  registerLink: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
});
