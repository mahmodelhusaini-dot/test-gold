import React, { useState } from "react";
import {
  Alert,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { useGetSystemSettings } from "@workspace/api-client-react";
import { getGetSystemSettingsQueryKey } from "@workspace/api-client-react";

interface SettingRowProps {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  showChevron?: boolean;
}

function SettingRow({ icon, label, value, onPress, danger, showChevron = true }: SettingRowProps) {
  const colors = useColors();

  return (
    <TouchableOpacity
      style={[styles.row, { borderBottomColor: colors.border }]}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={onPress ? 0.7 : 1}
    >
      <View style={[styles.rowIcon, { backgroundColor: danger ? colors.destructive + "22" : colors.surfaceHigh }]}>
        <Feather name={icon} size={18} color={danger ? colors.destructive : colors.gold} />
      </View>
      <Text style={[styles.rowLabel, { color: danger ? colors.destructive : colors.foreground }]}>
        {label}
      </Text>
      {value ? (
        <Text style={[styles.rowValue, { color: colors.mutedForeground }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {showChevron && onPress ? (
        <Feather name="chevron-left" size={16} color={colors.mutedForeground} />
      ) : null}
    </TouchableOpacity>
  );
}

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [textModal, setTextModal] = useState<{ title: string; content: string } | null>(null);

  const { data: settings, isLoading: settingsLoading } = useGetSystemSettings({
    query: { queryKey: getGetSystemSettingsQueryKey() },
  });

  async function handleLogout() {
    const doLogout = async () => {
      setLoggingOut(true);
      try {
        await logout();
        router.replace("/auth/login");
      } finally {
        setLoggingOut(false);
      }
    };

    if (Platform.OS === "web") {
      if (window.confirm("هل أنت متأكد أنك تريد تسجيل الخروج؟")) {
        await doLogout();
      }
    } else {
      Alert.alert(
        "تسجيل الخروج",
        "هل أنت متأكد أنك تريد تسجيل الخروج؟",
        [
          { text: "إلغاء", style: "cancel" },
          { text: "تسجيل الخروج", style: "destructive", onPress: doLogout },
        ],
      );
    }
  }

  function handleShowTerms() {
    const content = settings?.termsAndConditions;
    if (settingsLoading) {
      Alert.alert("", "جارٍ التحميل...");
      return;
    }
    if (!content) {
      Alert.alert("", "لا تتوفر شروط واحكام حالياً");
      return;
    }
    setTextModal({ title: "الشروط والأحكام", content });
  }

  function handleShowPrivacy() {
    const content = settings?.privacyPolicy;
    if (settingsLoading) {
      Alert.alert("", "جارٍ التحميل...");
      return;
    }
    if (!content) {
      Alert.alert("", "لا تتوفر سياسة خصوصية حالياً");
      return;
    }
    setTextModal({ title: "سياسة الخصوصية", content });
  }

  async function handleContactWhatsApp() {
    const phone = settings?.supportWhatsapp?.replace(/[^0-9]/g, "") || "";
    if (phone) {
      Linking.openURL(`https://wa.me/${phone}`);
    }
  }

  async function handleContactTelegram() {
    const handle = settings?.supportTelegram || "";
    if (handle) {
      Linking.openURL(`https://t.me/${handle.replace("@", "")}`);
    }
  }

  async function handleResetOnboarding() {
    await AsyncStorage.removeItem("onboarding_done");
    router.replace("/onboarding");
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.profileCard}>
        <View style={[styles.avatar, { backgroundColor: colors.gold + "22", borderColor: colors.gold }]}>
          <Feather name="user" size={32} color={colors.gold} />
        </View>
        <Text style={[styles.userName, { color: colors.foreground }]}>
          {user?.fullName || "المستخدم"}
        </Text>
        <Text style={[styles.userEmail, { color: colors.mutedForeground }]}>
          {user?.email || ""}
        </Text>
      </View>

      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
          الحساب
        </Text>
        <SettingRow
          icon="mail"
          label="البريد الإلكتروني"
          value={user?.email}
          showChevron={false}
        />
        <SettingRow
          icon="phone"
          label="رقم الهاتف"
          value={user?.phone}
          showChevron={false}
        />
        <SettingRow
          icon="dollar-sign"
          label="الحد الأدنى للإيداع"
          value={`$${settings?.minDeposit || 50}`}
          showChevron={false}
        />
      </View>

      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
          الدعم والتواصل
        </Text>
        <SettingRow
          icon="message-circle"
          label="تواصل عبر واتساب"
          value={settings?.supportWhatsapp}
          onPress={handleContactWhatsApp}
        />
        <SettingRow
          icon="send"
          label="تواصل عبر تيليغرام"
          value={settings?.supportTelegram}
          onPress={handleContactTelegram}
        />
      </View>

      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
          قانوني
        </Text>
        <SettingRow
          icon="file-text"
          label="الشروط والأحكام"
          onPress={handleShowTerms}
        />
        <SettingRow
          icon="shield"
          label="سياسة الخصوصية"
          onPress={handleShowPrivacy}
        />
      </View>

      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
          التطبيق
        </Text>
        <SettingRow
          icon="info"
          label="الإصدار"
          value="1.0.0"
          showChevron={false}
        />
        <SettingRow
          icon="refresh-cw"
          label="إعادة عرض الشاشة التعريفية"
          onPress={handleResetOnboarding}
        />
      </View>

      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        <SettingRow
          icon="log-out"
          label={loggingOut ? "جارٍ الخروج..." : "تسجيل الخروج"}
          onPress={loggingOut ? undefined : handleLogout}
          danger
        />
      </View>
    </ScrollView>

      <Modal visible={!!textModal} transparent animationType="slide" onRequestClose={() => setTextModal(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <TouchableOpacity onPress={() => setTextModal(null)} style={styles.modalClose}>
                <Feather name="x" size={22} color={colors.foreground} />
              </TouchableOpacity>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                {textModal?.title}
              </Text>
            </View>
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.modalBody}
              showsVerticalScrollIndicator={true}
            >
              <Text style={[styles.modalContent, { color: colors.mutedForeground }]}>
                {textModal?.content}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  profileCard: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 20,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  userName: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  section: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    overflow: "hidden",
  },
  sectionTitle: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_500Medium",
    textAlign: "right",
  },
  rowValue: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    maxWidth: 120,
    textAlign: "left",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    maxHeight: "85%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  modalTitle: {
    flex: 1,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    textAlign: "right",
  },
  modalClose: {
    padding: 4,
  },
  modalBody: {
    padding: 20,
    paddingBottom: 40,
  },
  modalContent: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    lineHeight: 26,
    textAlign: "right",
  },
});
