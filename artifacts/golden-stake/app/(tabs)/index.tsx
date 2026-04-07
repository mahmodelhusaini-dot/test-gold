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
import { StatCard } from "@/components/StatCard";
import type { Transaction } from "@workspace/api-client-react";
import {
  useGetProfile,
  useGetTransactions,
  getGetProfileQueryKey,
  getGetTransactionsQueryKey,
} from "@workspace/api-client-react";

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, isLoading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/auth/login");
    }
  }, [user, authLoading]);

  const { data: profile, isLoading: profileLoading, refetch } = useGetProfile({
    query: { enabled: !!user, queryKey: getGetProfileQueryKey() },
  });

  const { data: transactions, isLoading: txLoading } = useGetTransactions({
    query: { enabled: !!user, queryKey: getGetTransactionsQueryKey() },
  });

  if (authLoading || profileLoading) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.gold} />
      </View>
    );
  }

  if (!user) {
    return null;
  }

  const currentProfile = profile || user;
  const recentTransactions = (transactions || []).slice(0, 5);

  const balance = currentProfile.balance || 0;
  const totalInvested = currentProfile.totalInvested || 0;
  const totalProfit = currentProfile.totalProfit || 0;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingBottom:
            Platform.OS === "web"
              ? 120
              : insets.bottom + 90,
        },
      ]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={profileLoading}
          onRefresh={refetch}
          tintColor={colors.gold}
        />
      }
    >
      <View style={styles.welcomeSection}>
        <Text style={[styles.welcomeText, { color: colors.mutedForeground }]}>
          أهلاً بك،
        </Text>
        <Text style={[styles.userName, { color: colors.foreground }]}>
          {currentProfile.fullName}
        </Text>
        {currentProfile.profitBonus > 0 ? (
          <View style={[styles.bonusBadge, { backgroundColor: "rgba(212,175,55,0.15)", borderColor: colors.gold }]}>
            <Feather name="star" size={12} color={colors.gold} />
            <Text style={[styles.bonusText, { color: colors.gold }]}>
              مكافأة إحالة +{currentProfile.profitBonus}%
            </Text>
          </View>
        ) : null}
      </View>

      <View
        style={[
          styles.balanceCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.balanceLabel, { color: colors.mutedForeground }]}>
          الرصيد المتاح
        </Text>
        <Text style={[styles.balanceAmount, { color: colors.gold }]}>
          ${balance.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </Text>
        <View style={styles.balanceActions}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.gold }]}
            onPress={() => router.push("/(tabs)/wallet")}
          >
            <Feather name="arrow-down-circle" size={16} color="#121212" />
            <Text style={styles.actionBtnText}>إيداع</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionBtnSecondary, { borderColor: colors.gold }]}
            onPress={() => router.push("/(tabs)/wallet")}
          >
            <Feather name="arrow-up-circle" size={16} color={colors.gold} />
            <Text style={[styles.actionBtnText, { color: colors.gold }]}>سحب</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.statsGrid}>
        <StatCard
          label="إجمالي المستثمر"
          value={`$${totalInvested.toLocaleString("en", { maximumFractionDigits: 0 })}`}
          color={colors.info}
        />
        <StatCard
          label="إجمالي الأرباح"
          value={`$${totalProfit.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          color={colors.success}
        />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <TouchableOpacity onPress={() => router.push("/(tabs)/investment")}>
            <Text style={[styles.sectionLink, { color: colors.gold }]}>
              عرض الكل
            </Text>
          </TouchableOpacity>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            الاستثمارات السريعة
          </Text>
        </View>
        <TouchableOpacity
          style={[
            styles.investCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onPress={() => router.push("/(tabs)/investment")}
          testID="invest-now-button"
        >
          <View style={styles.investCardContent}>
            <View>
              <Text style={[styles.investTitle, { color: colors.foreground }]}>
                ابدأ الاستثمار الآن
              </Text>
              <Text style={[styles.investDesc, { color: colors.mutedForeground }]}>
                عوائد تصل إلى 24% سنوياً
              </Text>
            </View>
            <View style={[styles.investIcon, { backgroundColor: "rgba(212,175,55,0.15)" }]}>
              <Feather name="trending-up" size={28} color={colors.gold} />
            </View>
          </View>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <TouchableOpacity onPress={() => router.push("/(tabs)/wallet")}>
            <Text style={[styles.sectionLink, { color: colors.gold }]}>
              عرض الكل
            </Text>
          </TouchableOpacity>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            آخر المعاملات
          </Text>
        </View>

        {txLoading ? (
          <ActivityIndicator color={colors.gold} />
        ) : recentTransactions.length === 0 ? (
          <View style={[styles.emptyState, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="inbox" size={32} color={colors.mutedForeground} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              لا توجد معاملات بعد
            </Text>
          </View>
        ) : (
          recentTransactions.map((tx: Transaction) => (
            <View
              key={tx.id}
              style={[
                styles.txItem,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View>
                <Text style={[styles.txType, { color: colors.foreground }]}>
                  {tx.type === "deposit" ? "إيداع" : tx.type === "withdrawal" ? "سحب" : "مكافأة"}
                </Text>
                <Text style={[styles.txDate, { color: colors.mutedForeground }]}>
                  {new Date(tx.createdAt).toLocaleDateString("ar")}
                </Text>
              </View>
              <View style={styles.txRight}>
                <Text
                  style={[
                    styles.txAmount,
                    {
                      color:
                        tx.type === "withdrawal"
                          ? colors.destructive
                          : colors.success,
                    },
                  ]}
                >
                  {tx.type === "withdrawal" ? "-" : "+"}${tx.amount}
                </Text>
                <View
                  style={[
                    styles.txStatus,
                    {
                      backgroundColor:
                        tx.status === "approved"
                          ? "rgba(34,197,94,0.15)"
                          : tx.status === "rejected"
                            ? "rgba(255,77,77,0.15)"
                            : "rgba(245,158,11,0.15)",
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.txStatusText,
                      {
                        color:
                          tx.status === "approved"
                            ? colors.success
                            : tx.status === "rejected"
                              ? colors.destructive
                              : colors.warning,
                      },
                    ]}
                  >
                    {tx.status === "approved"
                      ? "مكتمل"
                      : tx.status === "rejected"
                        ? "مرفوض"
                        : "قيد الانتظار"}
                  </Text>
                </View>
              </View>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, gap: 24 },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  welcomeSection: {
    alignItems: "flex-end",
    gap: 4,
  },
  welcomeText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  userName: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
  },
  bonusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    marginTop: 4,
  },
  bonusText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  balanceCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  balanceLabel: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  balanceAmount: {
    fontSize: 42,
    fontFamily: "Inter_700Bold",
    letterSpacing: -1,
  },
  balanceActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  actionBtnSecondary: {
    backgroundColor: "transparent",
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "#121212",
  },
  statsGrid: {
    flexDirection: "row",
    gap: 12,
  },
  section: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  sectionLink: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  investCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
  },
  investCardContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  investTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    textAlign: "right",
  },
  investDesc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginTop: 4,
    textAlign: "right",
  },
  investIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyState: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 32,
    alignItems: "center",
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  txItem: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  txType: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    textAlign: "right",
  },
  txDate: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
    marginTop: 2,
  },
  txRight: {
    alignItems: "flex-start",
    gap: 4,
  },
  txAmount: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  txStatus: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 20,
  },
  txStatusText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
  },
});
