import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/hooks/useColors";
import { useQuery } from "@tanstack/react-query";

type TxStatus = "pending" | "approved" | "rejected" | "cancelled";

interface AdminTransaction {
  id: string;
  type: string;
  amount: number;
  status: TxStatus;
  currency: string;
  createdAt: string;
  userId?: string;
  txHash?: string | null;
  walletAddress?: string | null;
  notes?: string | null;
  metadata?: Record<string, unknown>;
}

function StatusBadge({ status }: { status: TxStatus }) {
  const colors = useColors();
  const map: Record<TxStatus, { label: string; color: string }> = {
    pending:   { label: "قيد الانتظار", color: "#F59E0B" },
    approved:  { label: "مقبول",        color: "#10B981" },
    rejected:  { label: "مرفوض",        color: "#EF4444" },
    cancelled: { label: "ملغي",         color: colors.mutedForeground },
  };
  const { label, color } = map[status] ?? map.pending;
  return (
    <View style={[styles.badge, { backgroundColor: color + "22" }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

function TypeLabel({ type }: { type: string }) {
  const map: Record<string, string> = {
    deposit:    "إيداع",
    withdrawal: "سحب",
    stake:      "استثمار",
    profit:     "أرباح",
    commission: "عمولة",
  };
  return <Text>{map[type] ?? type}</Text>;
}

export default function AdminScreen() {
  const colors = useColors();
  const { user, token } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const base = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;

  const { data: transactions, refetch, isLoading } = useQuery<AdminTransaction[]>({
    queryKey: ["admin-transactions"],
    enabled: user?.isAdmin === true,
    queryFn: async () => {
      const res = await fetch(`${base}/api/admin/transactions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("فشل تحميل المعاملات");
      return res.json() as Promise<AdminTransaction[]>;
    },
  });

  if (!user?.isAdmin) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Feather name="lock" size={48} color={colors.mutedForeground} />
        <Text style={[styles.noAccessText, { color: colors.mutedForeground }]}>
          غير مصرح لك بالوصول
        </Text>
      </View>
    );
  }

  const pending = (transactions ?? []).filter(
    (t) => (t as AdminTransaction).status === "pending",
  ) as AdminTransaction[];

  const recent = (transactions ?? []).slice(0, 20) as AdminTransaction[];

  async function handleAction(txId: string, action: "approve" | "reject") {
    setActionLoading(txId + action);
    try {
      const base = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;
      const res = await fetch(`${base}/api/transactions/${txId}/${action}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error ?? "فشلت العملية");
      }
      await refetch();
    } catch (err) {
      Alert.alert("خطأ", err instanceof Error ? err.message : "فشلت العملية");
    } finally {
      setActionLoading(null);
    }
  }

  async function onRefresh() {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.gold}
        />
      }
    >
      {/* Header */}
      <View style={styles.pageHeader}>
        <Feather name="shield" size={24} color={colors.gold} />
        <Text style={[styles.pageTitle, { color: colors.gold }]}>
          لوحة الإدارة
        </Text>
      </View>

      {/* Stats row */}
      <View style={styles.statsRow}>
        <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.statValue, { color: colors.gold }]}>{pending.length}</Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>طلبات معلقة</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.statValue, { color: colors.foreground }]}>{(transactions ?? []).length}</Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>إجمالي المعاملات</Text>
        </View>
      </View>

      {/* Pending section */}
      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
        الطلبات المعلقة
      </Text>

      {isLoading ? (
        <ActivityIndicator color={colors.gold} style={{ marginVertical: 24 }} />
      ) : pending.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="check-circle" size={32} color="#10B981" />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            لا توجد طلبات معلقة
          </Text>
        </View>
      ) : (
        pending.map((tx) => (
          <View
            key={tx.id}
            style={[styles.txCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={styles.txHeader}>
              <StatusBadge status={tx.status} />
              <Text style={[styles.txType, { color: colors.foreground }]}>
                <TypeLabel type={tx.type} />
              </Text>
            </View>

            <View style={styles.txDetails}>
              <Text style={[styles.txAmount, { color: colors.gold }]}>
                {tx.amount.toLocaleString("ar-SA")} {tx.currency}
              </Text>
              <Text style={[styles.txDate, { color: colors.mutedForeground }]}>
                {new Date(tx.createdAt).toLocaleDateString("ar-SA")}
              </Text>
            </View>

            {tx.walletAddress ? (
              <Text style={[styles.txMeta, { color: colors.mutedForeground }]}>
                المحفظة: {tx.walletAddress}
              </Text>
            ) : null}

            {tx.txHash ? (
              <Text style={[styles.txMeta, { color: colors.mutedForeground }]}>
                Hash: {tx.txHash.slice(0, 20)}...
              </Text>
            ) : null}

            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[styles.actionBtn, styles.approveBtn]}
                onPress={() => handleAction(tx.id, "approve")}
                disabled={actionLoading !== null}
              >
                {actionLoading === tx.id + "approve" ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Feather name="check" size={14} color="#fff" />
                    <Text style={styles.actionBtnText}>قبول</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtn, styles.rejectBtn]}
                onPress={() => handleAction(tx.id, "reject")}
                disabled={actionLoading !== null}
              >
                {actionLoading === tx.id + "reject" ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Feather name="x" size={14} color="#fff" />
                    <Text style={styles.actionBtnText}>رفض</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}

      {/* Recent transactions */}
      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
        آخر المعاملات
      </Text>

      {recent.map((tx) => (
        <View
          key={tx.id}
          style={[styles.txRow, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.txType, { color: colors.foreground }]}>
              <TypeLabel type={tx.type} />
              {"  "}
              <Text style={{ color: colors.gold }}>
                {tx.amount.toLocaleString("ar-SA")} {tx.currency}
              </Text>
            </Text>
            <Text style={[styles.txDate, { color: colors.mutedForeground }]}>
              {new Date(tx.createdAt).toLocaleDateString("ar-SA")}
            </Text>
          </View>
          <StatusBadge status={tx.status} />
        </View>
      ))}

      <View style={{ height: 100 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  noAccessText: { fontSize: 16, fontFamily: "Inter_500Medium" },
  pageHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 20,
    justifyContent: "flex-end",
  },
  pageTitle: { fontSize: 22, fontFamily: "Inter_700Bold" },
  statsRow: { flexDirection: "row", gap: 12, marginBottom: 24 },
  statCard: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    gap: 4,
  },
  statValue: { fontSize: 28, fontFamily: "Inter_700Bold" },
  statLabel: { fontSize: 12, fontFamily: "Inter_400Regular" },
  sectionTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 12,
    textAlign: "right",
  },
  emptyCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 32,
    alignItems: "center",
    gap: 12,
    marginBottom: 24,
  },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  txCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
    gap: 10,
  },
  txHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  txDetails: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  txType: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  txAmount: { fontSize: 18, fontFamily: "Inter_700Bold" },
  txDate: { fontSize: 12, fontFamily: "Inter_400Regular" },
  txMeta: { fontSize: 11, fontFamily: "Inter_400Regular" },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
  },
  approveBtn: { backgroundColor: "#10B981" },
  rejectBtn: { backgroundColor: "#EF4444" },
  actionBtnText: {
    color: "#fff",
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  badgeText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  txRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
    gap: 10,
  },
});
