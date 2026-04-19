import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { useUnread } from "@/contexts/UnreadContext";
import type { Notification } from "@workspace/api-client-react";
import {
  useGetNotifications,
  useMarkNotificationRead,
  getGetNotificationsQueryKey,
  useGetSystemSettings,
  getGetSystemSettingsQueryKey,
} from "@workspace/api-client-react";

const TYPE_ICONS: Record<string, string> = {
  info: "info",
  success: "check-circle",
  warning: "alert-triangle",
  error: "alert-circle",
};

const TYPE_COLORS_MAP = {
  info: "info",
  success: "success",
  warning: "warning",
  error: "destructive",
} as const;

export default function ContactScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, token, isLoading: authLoading } = useAuth();
  const { clearUnread } = useUnread();
  const [dmText, setDmText] = useState("");
  const [sending, setSending] = useState(false);

  const base = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;

  useEffect(() => {
    if (!authLoading && !user) router.replace("/auth/login");
  }, [user, authLoading]);

  useFocusEffect(
    useCallback(() => {
      clearUnread();
    }, [clearUnread])
  );

  const {
    data: notifications,
    isLoading,
    refetch,
  } = useGetNotifications({
    query: { enabled: !!user, queryKey: getGetNotificationsQueryKey() },
  });

  const { data: settings } = useGetSystemSettings({
    query: { queryKey: getGetSystemSettingsQueryKey() },
  });

  const { mutateAsync: markRead } = useMarkNotificationRead();

  async function handleMarkRead(id: string) {
    try {
      await markRead({ id });
      refetch();
    } catch {}
  }

  function openWhatsApp() {
    const phone = (settings?.supportWhatsapp || "").replace(/[^0-9]/g, "");
    if (!phone) return Alert.alert("", "رقم الواتساب غير متاح حالياً");
    Linking.openURL(`https://wa.me/${phone}`).catch(() =>
      Alert.alert("خطأ", "تعذّر فتح الواتساب")
    );
  }

  function openTelegram() {
    const handle = (settings?.supportTelegram || "").replace(/^@/, "");
    if (!handle) return Alert.alert("", "حساب التليجرام غير متاح حالياً");
    Linking.openURL(`https://t.me/${handle}`).catch(() =>
      Alert.alert("خطأ", "تعذّر فتح التليجرام")
    );
  }

  async function handleSendDM() {
    if (!dmText.trim()) return;
    try {
      setSending(true);
      const res = await fetch(`${base}/api/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: dmText.trim() }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error || "فشل الإرسال");
      }
      setDmText("");
      if (Platform.OS === "web") {
        setTimeout(() => window.alert("تم الإرسال ✓\n\nتم إرسال رسالتك للإدارة وسنرد عليك قريباً"), 50);
      } else {
        Alert.alert("تم الإرسال ✓", "تم إرسال رسالتك للإدارة وسنرد عليك قريباً");
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "حدث خطأ";
      if (Platform.OS === "web") {
        setTimeout(() => window.alert(`خطأ\n\n${msg}`), 50);
      } else {
        Alert.alert("خطأ", msg);
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: Platform.OS === "web" ? 120 : insets.bottom + 90 },
      ]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={colors.gold} />
      }
    >
      {/* ── Page title ── */}
      <Text style={[styles.pageTitle, { color: colors.foreground }]}>تواصل</Text>

      {/* ── Contact Us Section ── */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.cardHeader}>
          <Feather name="headphones" size={18} color={colors.gold} />
          <Text style={[styles.cardTitle, { color: colors.foreground }]}>تواصل معنا</Text>
        </View>
        <Text style={[styles.cardSubtitle, { color: colors.mutedForeground }]}>
          فريق الدعم متاح لمساعدتك في أي وقت
        </Text>
        <View style={styles.contactRow}>
          <TouchableOpacity
            style={[styles.contactBtn, { backgroundColor: "#25D366" }]}
            onPress={openWhatsApp}
          >
            <Feather name="message-circle" size={20} color="#fff" />
            <Text style={styles.contactBtnText}>واتساب</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.contactBtn, { backgroundColor: "#229ED9" }]}
            onPress={openTelegram}
          >
            <Feather name="send" size={20} color="#fff" />
            <Text style={styles.contactBtnText}>تليجرام</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Direct Message Section ── */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.cardHeader}>
          <Feather name="mail" size={18} color={colors.gold} />
          <Text style={[styles.cardTitle, { color: colors.foreground }]}>رسالة مباشرة للإدارة</Text>
        </View>
        <Text style={[styles.cardSubtitle, { color: colors.mutedForeground }]}>
          أرسل سؤالك أو ملاحظتك وسيردّ عليك فريقنا
        </Text>
        <TextInput
          style={[
            styles.dmInput,
            { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.surface },
          ]}
          value={dmText}
          onChangeText={setDmText}
          placeholder="اكتب رسالتك هنا..."
          placeholderTextColor={colors.mutedForeground}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          textAlign="right"
          maxLength={1000}
        />
        <View style={styles.dmFooter}>
          <Text style={[styles.charCount, { color: colors.mutedForeground }]}>
            {dmText.length}/1000
          </Text>
          <TouchableOpacity
            style={[
              styles.sendBtn,
              { backgroundColor: colors.gold },
              (sending || !dmText.trim()) && { opacity: 0.5 },
            ]}
            onPress={handleSendDM}
            disabled={sending || !dmText.trim()}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#000" />
            ) : (
              <>
                <Feather name="send" size={15} color="#000" />
                <Text style={styles.sendBtnText}>إرسال</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Notifications List ── */}
      <View style={styles.sectionHeader}>
        <Feather name="bell" size={16} color={colors.mutedForeground} />
        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>الإشعارات</Text>
      </View>

      {isLoading ? (
        <ActivityIndicator color={colors.gold} size="large" style={{ marginTop: 20 }} />
      ) : (notifications || []).length === 0 ? (
        <View style={[styles.emptyState, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="bell-off" size={36} color={colors.mutedForeground} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>لا توجد إشعارات</Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            ستظهر هنا تحديثات حسابك وطلباتك
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {(notifications || []).map((notif: Notification) => {
            const iconName =
              (TYPE_ICONS[notif.type] as keyof typeof Feather.glyphMap) || "info";
            const colorKey = TYPE_COLORS_MAP[notif.type as keyof typeof TYPE_COLORS_MAP] || "info";
            const iconColor = colors[colorKey as keyof typeof colors] as string;

            return (
              <TouchableOpacity
                key={notif.id}
                style={[
                  styles.notifItem,
                  {
                    backgroundColor: notif.isRead ? colors.card : colors.surface,
                    borderColor: colors.border,
                    borderLeftWidth: notif.isRead ? 0 : 3,
                    borderLeftColor: notif.isRead ? "transparent" : colors.gold,
                  },
                ]}
                onPress={() => !notif.isRead && handleMarkRead(notif.id)}
              >
                <View style={[styles.iconContainer, { backgroundColor: `${iconColor}22` }]}>
                  <Feather name={iconName} size={20} color={iconColor} />
                </View>
                <View style={styles.notifBody}>
                  <View style={styles.notifHeader}>
                    {!notif.isRead ? (
                      <View style={[styles.unreadDot, { backgroundColor: colors.gold }]} />
                    ) : null}
                    <Text style={[styles.notifTitle, { color: colors.foreground }]}>
                      {notif.title}
                    </Text>
                  </View>
                  <Text style={[styles.notifMessage, { color: colors.mutedForeground }]}>
                    {notif.message}
                  </Text>
                  <Text style={[styles.notifDate, { color: colors.mutedForeground }]}>
                    {new Date(notif.createdAt).toLocaleDateString("ar", {
                      day: "numeric",
                      month: "long",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, gap: 16 },
  pageTitle: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    textAlign: "right",
  },

  // Contact card
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    justifyContent: "flex-end",
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    textAlign: "right",
  },
  cardSubtitle: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
    lineHeight: 20,
  },
  contactRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  contactBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
  },
  contactBtnText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },

  // Direct message
  dmInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    minHeight: 110,
    lineHeight: 22,
  },
  dmFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  charCount: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  sendBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  sendBtnText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "#000",
  },

  // Section divider
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    justifyContent: "flex-end",
    marginTop: 4,
  },
  sectionLabel: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  // Notifications list
  emptyState: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 40,
    alignItems: "center",
    gap: 12,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  list: { gap: 10 },
  notifItem: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    flexDirection: "row",
    gap: 14,
    alignItems: "flex-start",
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  notifBody: { flex: 1, gap: 4 },
  notifHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    justifyContent: "flex-end",
  },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
  notifTitle: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    textAlign: "right",
  },
  notifMessage: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
    lineHeight: 20,
  },
  notifDate: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
    marginTop: 4,
  },
});
