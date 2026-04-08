import React, { useEffect } from "react";
import {
  ActivityIndicator,
  Clipboard,
  Linking,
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
import * as Haptics from "expo-haptics";

import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import type { ReferralMember } from "@workspace/api-client-react";
import {
  useGetReferralInfo,
  getGetReferralInfoQueryKey,
} from "@workspace/api-client-react";

export default function ReferralScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, isLoading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && !user) router.replace("/auth/login");
  }, [user, authLoading]);

  const {
    data: referralInfo,
    isLoading,
    refetch,
  } = useGetReferralInfo({
    query: { enabled: !!user, queryKey: getGetReferralInfoQueryKey() },
  });

  function copyCode() {
    if (referralInfo?.referralCode) {
      Clipboard.setString(referralInfo.referralCode);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }

  function shareOnWhatsApp() {
    if (!referralInfo?.referralCode) return;
    const message = `انضم إلى Golden Stake - منصة الاستثمار الذهبي واستخدم كود الإحالة ${referralInfo.referralCode} للحصول على مكافأة +1% على أرباحك! 🌟\n\nسجل الآن وابدأ استثمارك المربح.`;
    Linking.openURL(
      `https://wa.me/?text=${encodeURIComponent(message)}`,
    );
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
        برنامج الإحالة
      </Text>

      <View
        style={[
          styles.infoCard,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.infoTitle, { color: colors.gold }]}>
          كيف يعمل البرنامج؟
        </Text>
        <View style={styles.infoRow}>
          <View style={[styles.infoBadge, { backgroundColor: "rgba(34,197,94,0.15)" }]}>
            <Text style={[styles.infoBadgeText, { color: colors.success }]}>+1%</Text>
          </View>
          <Text style={[styles.infoText, { color: colors.foreground }]}>
            يحصل صديقك المُحال على مكافأة إضافية +1% على أرباحه من المنصة
          </Text>
        </View>
        <View style={styles.infoRow}>
          <View style={[styles.infoBadge, { backgroundColor: "rgba(212,175,55,0.15)" }]}>
            <Text style={[styles.infoBadgeText, { color: colors.gold }]}>10%</Text>
          </View>
          <Text style={[styles.infoText, { color: colors.foreground }]}>
            تحصل على مكافأة إضافية من المنصة تُعادل 10% من أرباح صديقك بعد اكتمال خطته الاستثمارية — دون أي خصم منه
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.codeCard,
          { backgroundColor: colors.surface, borderColor: colors.gold },
        ]}
      >
        <Text style={[styles.codeLabel, { color: colors.mutedForeground }]}>
          كود الإحالة الخاص بك
        </Text>
        {isLoading ? (
          <ActivityIndicator color={colors.gold} />
        ) : (
          <Text style={[styles.code, { color: colors.gold }]}>
            {referralInfo?.referralCode || "---"}
          </Text>
        )}
        <View style={styles.codeActions}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: "rgba(212,175,55,0.15)", borderColor: colors.gold }]}
            onPress={copyCode}
          >
            <Feather name="copy" size={16} color={colors.gold} />
            <Text style={[styles.actionText, { color: colors.gold }]}>نسخ</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: "#25D366", borderColor: "#25D366" }]}
            onPress={shareOnWhatsApp}
            testID="whatsapp-share-button"
          >
            <Feather name="share-2" size={16} color="#ffffff" />
            <Text style={[styles.actionText, { color: "#ffffff" }]}>
              مشاركة عبر واتساب
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View
          style={[
            styles.statBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.statValue, { color: colors.gold }]}>
            {referralInfo?.totalReferrals || 0}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
            إجمالي الإحالات
          </Text>
        </View>
        <View
          style={[
            styles.statBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.statValue, { color: colors.warning }]}>
            ${(referralInfo?.pendingCommission || 0).toFixed(2)}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
            عمولة معلقة
          </Text>
        </View>
        <View
          style={[
            styles.statBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.statValue, { color: colors.success }]}>
            ${(referralInfo?.paidCommission || 0).toFixed(2)}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
            عمولة مدفوعة
          </Text>
        </View>
      </View>

      <Text style={[styles.teamTitle, { color: colors.foreground }]}>
        فريقي
      </Text>

      {isLoading ? (
        <ActivityIndicator color={colors.gold} />
      ) : (referralInfo?.team || []).length === 0 ? (
        <View
          style={[
            styles.emptyTeam,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Feather name="users" size={36} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            لا أعضاء في فريقك بعد
          </Text>
          <Text style={[styles.emptySubText, { color: colors.mutedForeground }]}>
            شارك كودك لبدء بناء فريقك
          </Text>
        </View>
      ) : (
        <View style={styles.teamList}>
          <View style={[styles.tableHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.tableHeaderText, { color: colors.mutedForeground }]}>
              العمولة
            </Text>
            <Text style={[styles.tableHeaderText, { color: colors.mutedForeground }]}>
              مستثمر
            </Text>
            <Text style={[styles.tableHeaderText, { color: colors.mutedForeground }]}>
              الاسم
            </Text>
          </View>
          {(referralInfo?.team || []).map((member: ReferralMember) => (
            <View
              key={member.id}
              style={[
                styles.teamRow,
                { borderBottomColor: colors.border },
              ]}
            >
              <Text style={[styles.teamCommission, { color: colors.success }]}>
                ${member.commission.toFixed(2)}
              </Text>
              <Text style={[styles.teamInvested, { color: colors.foreground }]}>
                ${member.totalInvested.toLocaleString("en")}
              </Text>
              <Text style={[styles.teamName, { color: colors.foreground }]}>
                {member.fullName}
              </Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, gap: 20 },
  pageTitle: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    textAlign: "right",
  },
  infoCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  infoTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    textAlign: "right",
    marginBottom: 4,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  infoBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    minWidth: 50,
    alignItems: "center",
  },
  infoBadgeText: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
    lineHeight: 20,
  },
  codeCard: {
    borderRadius: 20,
    borderWidth: 2,
    padding: 24,
    alignItems: "center",
    gap: 16,
  },
  codeLabel: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  code: {
    fontSize: 36,
    fontFamily: "Inter_700Bold",
    letterSpacing: 4,
  },
  codeActions: {
    flexDirection: "row",
    gap: 12,
    flexWrap: "wrap",
    justifyContent: "center",
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  actionText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
  },
  statBox: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    alignItems: "center",
    gap: 4,
  },
  statValue: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  statLabel: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  teamTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    textAlign: "right",
  },
  emptyTeam: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 40,
    alignItems: "center",
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  emptySubText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  teamList: {
    borderRadius: 16,
    overflow: "hidden",
  },
  tableHeader: {
    flexDirection: "row",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  tableHeaderText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  teamRow: {
    flexDirection: "row",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  teamName: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
  },
  teamInvested: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
  },
  teamCommission: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
});
