import React, { useEffect } from "react";
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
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
import { useAuth } from "@/contexts/AuthContext";
import type { Notification } from "@workspace/api-client-react";
import {
  useGetNotifications,
  useMarkNotificationRead,
  getGetNotificationsQueryKey,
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

export default function NotificationsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, isLoading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && !user) router.replace("/auth/login");
  }, [user, authLoading]);

  const {
    data: notifications,
    isLoading,
    refetch,
  } = useGetNotifications({
    query: { enabled: !!user, queryKey: getGetNotificationsQueryKey() },
  });

  const { mutateAsync: markRead } = useMarkNotificationRead();

  async function handleMarkRead(id: string) {
    try {
      await markRead({ id });
      refetch();
    } catch {}
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingBottom: Platform.OS === "web" ? 120 : insets.bottom + 90,
        },
      ]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isLoading}
          onRefresh={refetch}
          tintColor={colors.gold}
        />
      }
    >
      <Text style={[styles.pageTitle, { color: colors.foreground }]}>
        الإشعارات
      </Text>

      {isLoading ? (
        <ActivityIndicator color={colors.gold} size="large" />
      ) : (notifications || []).length === 0 ? (
        <View
          style={[
            styles.emptyState,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Feather name="bell-off" size={40} color={colors.mutedForeground} />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            لا توجد إشعارات
          </Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            ستظهر هنا تحديثات حسابك وطلباتك
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {(notifications || []).map((notif: Notification) => {
            const iconName =
              (TYPE_ICONS[notif.type] as keyof typeof Feather.glyphMap) ||
              "info";
            const colorKey = TYPE_COLORS_MAP[notif.type as keyof typeof TYPE_COLORS_MAP] || "info";
            const iconColor = colors[colorKey as keyof typeof colors] as string;

            return (
              <TouchableOpacity
                key={notif.id}
                style={[
                  styles.notifItem,
                  {
                    backgroundColor: notif.isRead
                      ? colors.card
                      : colors.surface,
                    borderColor: colors.border,
                    borderLeftWidth: notif.isRead ? 0 : 3,
                    borderLeftColor: notif.isRead ? "transparent" : colors.gold,
                  },
                ]}
                onPress={() =>
                  !notif.isRead && handleMarkRead(notif.id)
                }
                testID={`notification-${notif.id}`}
              >
                <View
                  style={[
                    styles.iconContainer,
                    { backgroundColor: `${iconColor}22` },
                  ]}
                >
                  <Feather name={iconName} size={20} color={iconColor} />
                </View>
                <View style={styles.notifBody}>
                  <View style={styles.notifHeader}>
                    {!notif.isRead ? (
                      <View
                        style={[
                          styles.unreadDot,
                          { backgroundColor: colors.gold },
                        ]}
                      />
                    ) : null}
                    <Text
                      style={[
                        styles.notifTitle,
                        { color: colors.foreground },
                      ]}
                    >
                      {notif.title}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.notifMessage,
                      { color: colors.mutedForeground },
                    ]}
                  >
                    {notif.message}
                  </Text>
                  <Text
                    style={[
                      styles.notifDate,
                      { color: colors.mutedForeground },
                    ]}
                  >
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
  emptyState: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 48,
    alignItems: "center",
    gap: 12,
    marginTop: 20,
  },
  emptyTitle: {
    fontSize: 18,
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
  notifBody: {
    flex: 1,
    gap: 4,
  },
  notifHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    justifyContent: "flex-end",
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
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
