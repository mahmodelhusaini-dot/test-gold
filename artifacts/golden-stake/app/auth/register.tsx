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

const TERMS_TEXT = `باستخدامك لمنصة Golden Stake، فإنك توافق على شروط الاستخدام وسياسة الخصوصية. العوائد المذكورة تقديرية وغير مضمونة. الاستثمار ينطوي على مخاطر.`;

export default function RegisterScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { login } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showTerms, setShowTerms] = useState(false);

  function validate(): boolean {
    const newErrors: Record<string, string> = {};
    if (!fullName.trim()) newErrors.fullName = "الاسم الكامل مطلوب";
    if (!email.trim()) newErrors.email = "البريد الإلكتروني مطلوب";
    else if (!/\S+@\S+\.\S+/.test(email)) newErrors.email = "بريد إلكتروني غير صالح";
    if (!phone.trim()) newErrors.phone = "رقم الهاتف مطلوب";
    if (!password) newErrors.password = "كلمة المرور مطلوبة";
    else if (password.length < 6) newErrors.password = "كلمة المرور يجب أن تكون 6 أحرف على الأقل";
    if (!confirmPassword) newErrors.confirmPassword = "تأكيد كلمة المرور مطلوب";
    else if (confirmPassword !== password) newErrors.confirmPassword = "كلمتا المرور غير متطابقتين";
    if (!agreedToTerms) newErrors.terms = "يجب الموافقة على الشروط والأحكام";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleRegister() {
    if (!validate()) return;
    setLoading(true);
    try {
      const response = await fetch(
        `https://${process.env.EXPO_PUBLIC_DOMAIN}/api/auth/register`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            phone: phone.trim(),
            password,
            referralCode: referralCode.trim() || undefined,
            legalConsent: true,
          }),
        },
      );
      const data = await response.json() as { token?: string; refreshToken?: string; user?: Parameters<typeof login>[1]; error?: string };
      if (!response.ok) {
        Alert.alert("خطأ", data.error || "فشل إنشاء الحساب");
        return;
      }
      if (data.token && data.user) {
        await login(data.token, data.user, data.refreshToken);
        router.replace("/(tabs)");
      }
    } catch {
      Alert.alert("خطأ", "فشل الاتصال بالخادم");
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
              paddingTop: Platform.OS === "web" ? 80 : insets.top + 16,
              paddingBottom: insets.bottom + 40,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.gold }]}>
              إنشاء حساب جديد
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              انضم إلى Golden Stake اليوم
            </Text>
          </View>

          <View style={styles.form}>
            <GoldInput
              label="الاسم الكامل"
              placeholder="أدخل اسمك الكامل"
              value={fullName}
              onChangeText={setFullName}
              error={errors.fullName}
              leftIcon={
                <Feather name="user" size={18} color={colors.mutedForeground} />
              }
            />

            <GoldInput
              label="البريد الإلكتروني"
              placeholder="example@email.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              error={errors.email}
              leftIcon={
                <Feather name="mail" size={18} color={colors.mutedForeground} />
              }
            />

            <GoldInput
              label="رقم الهاتف"
              placeholder="+966XXXXXXXXX"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              error={errors.phone}
              leftIcon={
                <Feather name="phone" size={18} color={colors.mutedForeground} />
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

            <GoldInput
              label="تأكيد كلمة المرور"
              placeholder="••••••••"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showConfirmPassword}
              error={errors.confirmPassword}
              leftIcon={
                <Feather name="lock" size={18} color={colors.mutedForeground} />
              }
              rightIcon={
                <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
                  <Feather
                    name={showConfirmPassword ? "eye-off" : "eye"}
                    size={18}
                    color={colors.mutedForeground}
                  />
                </TouchableOpacity>
              }
            />

            <GoldInput
              label="كود الإحالة (اختياري)"
              placeholder="أدخل كود الإحالة"
              value={referralCode}
              onChangeText={setReferralCode}
              autoCapitalize="characters"
              leftIcon={
                <Feather name="gift" size={18} color={colors.mutedForeground} />
              }
            />

            <TouchableOpacity
              onPress={() => setAgreedToTerms(!agreedToTerms)}
              style={styles.termsRow}
              testID="terms-checkbox"
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    backgroundColor: agreedToTerms
                      ? colors.gold
                      : "transparent",
                    borderColor: errors.terms
                      ? colors.destructive
                      : agreedToTerms
                        ? colors.gold
                        : colors.border,
                  },
                ]}
              >
                {agreedToTerms ? (
                  <Feather name="check" size={14} color="#121212" />
                ) : null}
              </View>
              <Text
                style={[styles.termsText, { color: colors.foreground }]}
              >
                أوافق على{" "}
                <Text
                  style={{ color: colors.gold }}
                  onPress={() => setShowTerms(true)}
                >
                  الشروط والأحكام وسياسة الخصوصية
                </Text>
              </Text>
            </TouchableOpacity>
            {errors.terms ? (
              <Text style={[styles.errorText, { color: colors.destructive }]}>
                {errors.terms}
              </Text>
            ) : null}

            {showTerms ? (
              <View
                style={[
                  styles.termsBox,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.termsContent, { color: colors.foreground }]}>
                  {TERMS_TEXT}
                </Text>
                <TouchableOpacity onPress={() => setShowTerms(false)}>
                  <Text style={[styles.closeTerms, { color: colors.gold }]}>
                    إغلاق
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <GoldButton
              title="إنشاء حساب"
              onPress={handleRegister}
              loading={loading}
            />

            <View style={styles.loginRow}>
              <Text style={[styles.loginText, { color: colors.mutedForeground }]}>
                لديك حساب بالفعل؟
              </Text>
              <TouchableOpacity onPress={() => router.push("/auth/login")}>
                <Text style={[styles.loginLink, { color: colors.gold }]}>
                  تسجيل الدخول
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
  },
  header: {
    alignItems: "center",
    marginBottom: 32,
    gap: 6,
  },
  title: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
  },
  subtitle: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  form: { gap: 16 },
  termsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  termsText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
    lineHeight: 20,
  },
  errorText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
  },
  termsBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  termsContent: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 22,
    textAlign: "right",
  },
  closeTerms: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  loginRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginTop: 8,
  },
  loginText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  loginLink: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
});
