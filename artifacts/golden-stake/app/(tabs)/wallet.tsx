import React, { useState, useEffect } from "react";
import {
  ActivityIndicator,
  Alert,
  Clipboard,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { GoldButton } from "@/components/GoldButton";
import { GoldInput } from "@/components/GoldInput";
import type { Transaction } from "@workspace/api-client-react";
import {
  useGetProfile,
  useGetTransactions,
  useGetSystemSettings,
  useCreateDeposit,
  useCreateWithdrawal,
  getGetProfileQueryKey,
  getGetTransactionsQueryKey,
  getGetSystemSettingsQueryKey,
} from "@workspace/api-client-react";

const CURRENCIES = ["USDT", "BTC", "ETH", "GOLD"];

export default function WalletScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, isLoading: authLoading } = useAuth();

  const [showDeposit, setShowDeposit] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);

  const [selectedCurrency, setSelectedCurrency] = useState("USDT");
  const [depositAmount, setDepositAmount] = useState("");
  const [txHash, setTxHash] = useState("");

  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawWallet, setWithdrawWallet] = useState("");
  const [withdrawCurrency, setWithdrawCurrency] = useState("USDT");

  useEffect(() => {
    if (!authLoading && !user) router.replace("/auth/login");
  }, [user, authLoading]);

  // Real-time profile fetch — keeps balance identical to Home page
  const {
    data: profile,
    refetch: refetchProfile,
  } = useGetProfile({
    query: { enabled: !!user, queryKey: getGetProfileQueryKey() },
  });

  const { data: transactions, isLoading, refetch: refetchTx } = useGetTransactions({
    query: { enabled: !!user, queryKey: getGetTransactionsQueryKey() },
  });

  function refetch() {
    refetchProfile();
    refetchTx();
  }

  const { data: settings } = useGetSystemSettings({
    query: { enabled: !!user, queryKey: getGetSystemSettingsQueryKey() },
  });

  const { mutateAsync: createDeposit, isPending: depositing } = useCreateDeposit();
  const { mutateAsync: createWithdrawal, isPending: withdrawing } = useCreateWithdrawal();

  function getWalletAddress(currency: string): string {
    if (!settings) return "جاري التحميل...";
    switch (currency) {
      case "USDT": return settings.usdtWallet || "";
      case "BTC": return settings.btcWallet || "";
      case "ETH": return settings.ethWallet || "";
      case "GOLD": return settings.goldWallet || "";
      default: return settings.usdtWallet || "";
    }
  }

  function copyAddress(address: string) {
    Clipboard.setString(address);
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    Alert.alert("تم النسخ", "تم نسخ العنوان بنجاح");
  }

  async function handleDeposit() {
    if (!depositAmount || !txHash) {
      Alert.alert("خطأ", "الرجاء تعبئة جميع الحقول");
      return;
    }
    const amount = parseFloat(depositAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert("خطأ", "أدخل مبلغاً صحيحاً");
      return;
    }
    try {
      await createDeposit({
        data: { amount, currency: selectedCurrency, txHash: txHash.trim() },
      });
      setDepositAmount("");
      setTxHash("");
      setShowDeposit(false);
      refetch();
      Alert.alert("تم الإرسال", "تم إرسال طلب الإيداع وهو قيد المراجعة");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "فشل إرسال الطلب";
      Alert.alert("خطأ", msg);
    }
  }

  async function handleWithdraw() {
    if (!withdrawAmount || !withdrawWallet) {
      Alert.alert("خطأ", "الرجاء تعبئة جميع الحقول");
      return;
    }
    const amount = parseFloat(withdrawAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert("خطأ", "أدخل مبلغاً صحيحاً");
      return;
    }
    try {
      await createWithdrawal({
        data: {
          amount,
          currency: withdrawCurrency,
          walletAddress: withdrawWallet.trim(),
        },
      });
      setWithdrawAmount("");
      setWithdrawWallet("");
      setShowWithdraw(false);
      refetch();
      Alert.alert("تم الإرسال", "تم إرسال طلب السحب وهو قيد المراجعة");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "فشل إرسال الطلب";
      Alert.alert("خطأ", msg);
    }
  }

  // Always use fresh API data; fall back to auth context only while loading
  const balance = profile?.balance ?? user?.balance ?? 0;
  const inStake = profile?.totalInvested ?? user?.totalInvested ?? 0;
  const totalNet = balance + inStake;
  const walletAddress = getWalletAddress(selectedCurrency);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>

      {/* ─── Balance Card ─── */}
      <View style={[styles.balanceCard, { backgroundColor: colors.card, borderColor: colors.gold }]}>
        <View style={styles.balanceMain}>
          <Text style={[styles.balanceTotalValue, { color: colors.gold }]}>
            ${totalNet.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </Text>
          <Text style={[styles.balanceTotalLabel, { color: colors.mutedForeground }]}>
            إجمالي الأصول
          </Text>
        </View>
        <View style={[styles.balanceDivider, { backgroundColor: colors.border }]} />
        <View style={styles.balanceRow}>
          <View style={styles.balanceItem}>
            <Text style={[styles.balanceItemValue, { color: colors.success }]}>
              ${balance.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
            <Text style={[styles.balanceItemLabel, { color: colors.mutedForeground }]}>متاح للسحب</Text>
          </View>
          <View style={[styles.balanceVDivider, { backgroundColor: colors.border }]} />
          <View style={styles.balanceItem}>
            <Text style={[styles.balanceItemValue, { color: colors.gold }]}>
              ${inStake.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
            <Text style={[styles.balanceItemLabel, { color: colors.mutedForeground }]}>في الاستثمار</Text>
          </View>
        </View>
      </View>

      {/* ─── Action Buttons ─── */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: colors.gold }]}
          onPress={() => setShowDeposit(true)}
        >
          <Feather name="arrow-down-circle" size={18} color="#121212" />
          <Text style={styles.actionBtnText}>إيداع</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}
          onPress={() => setShowWithdraw(true)}
        >
          <Feather name="arrow-up-circle" size={18} color={colors.foreground} />
          <Text style={[styles.actionBtnText, { color: colors.foreground }]}>سحب</Text>
        </TouchableOpacity>
      </View>

      {/* ─── History List ─── */}
      <Text style={[styles.historyTitle, { color: colors.foreground }]}>سجل المعاملات</Text>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Platform.OS === "web" ? 120 : insets.bottom + 90 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={colors.gold} />
        }
      >
        {isLoading ? (
          <ActivityIndicator color={colors.gold} size="large" style={{ marginTop: 32 }} />
        ) : (transactions || []).length === 0 ? (
          <View style={[styles.emptyState, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="inbox" size={36} color={colors.mutedForeground} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              لا توجد معاملات
            </Text>
          </View>
        ) : (
          <View style={styles.txList}>
            {(transactions || []).map((tx: Transaction) => {
              const isWithdraw = tx.type === "withdrawal";
              const isStake = tx.type === "stake";
              const iconName = isWithdraw ? "arrow-up" : isStake ? "trending-up" : "arrow-down";
              const iconBg = isWithdraw
                ? "rgba(255,77,77,0.15)"
                : isStake
                ? "rgba(212,175,55,0.15)"
                : "rgba(34,197,94,0.15)";
              const iconColor = isWithdraw
                ? colors.destructive
                : isStake
                ? colors.gold
                : colors.success;
              const amountColor = isWithdraw ? colors.destructive : isStake ? colors.gold : colors.success;
              const amountPrefix = isWithdraw ? "-" : "+";
              return (
                <View
                  key={tx.id}
                  style={[styles.txItem, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <View style={[styles.txIcon, { backgroundColor: iconBg }]}>
                    <Feather name={iconName} size={18} color={iconColor} />
                  </View>
                  <View style={styles.txMiddle}>
                    <Text style={[styles.txType, { color: colors.foreground }]}>
                      {tx.type === "deposit" ? "إيداع" : tx.type === "withdrawal" ? "سحب" : tx.type === "stake" ? "استثمار" : "مكافأة"}
                    </Text>
                    <Text style={[styles.txDate, { color: colors.mutedForeground }]}>
                      {new Date(tx.createdAt).toLocaleDateString("ar")}
                    </Text>
                  </View>
                  <View style={styles.txRight}>
                    <Text style={[styles.txAmount, { color: amountColor }]}>
                      {amountPrefix}${tx.amount}
                    </Text>
                    <View
                      style={[
                        styles.statusBadge,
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
                          styles.statusText,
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
                        {tx.status === "approved" ? "مكتمل" : tx.status === "rejected" ? "مرفوض" : "انتظار"}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* ═══════════════════════════════════════
          DEPOSIT FULL-SCREEN MODAL
      ═══════════════════════════════════════ */}
      <Modal
        visible={showDeposit}
        animationType="slide"
        onRequestClose={() => setShowDeposit(false)}
        statusBarTranslucent
      >
        <View style={[styles.modalScreen, { backgroundColor: colors.background }]}>
          {/* Header */}
          <View style={[styles.modalHeader, { borderBottomColor: colors.border, paddingTop: insets.top + 12 }]}>
            <TouchableOpacity onPress={() => setShowDeposit(false)} style={styles.closeBtn}>
              <Feather name="x" size={22} color={colors.foreground} />
            </TouchableOpacity>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>إيداع</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* Scrollable form */}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={[styles.modalContent, { paddingBottom: insets.bottom + 32 }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={[styles.formLabel, { color: colors.foreground }]}>اختر العملة</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.currencyRow}
            >
              {CURRENCIES.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.currencyBtn,
                    {
                      backgroundColor: selectedCurrency === c ? colors.gold : colors.surface,
                      borderColor: selectedCurrency === c ? colors.gold : colors.border,
                    },
                  ]}
                  onPress={() => setSelectedCurrency(c)}
                >
                  <Text style={[styles.currencyText, { color: selectedCurrency === c ? "#121212" : colors.foreground }]}>
                    {c}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={[styles.walletBox, { backgroundColor: colors.surface, borderColor: colors.gold }]}>
              <Text style={[styles.walletLabel, { color: colors.mutedForeground }]}>
                عنوان المحفظة ({selectedCurrency})
              </Text>
              <Text style={[styles.walletAddress, { color: colors.foreground }]} selectable>
                {walletAddress}
              </Text>
              <TouchableOpacity
                style={[styles.copyBtn, { backgroundColor: "rgba(212,175,55,0.15)" }]}
                onPress={() => copyAddress(walletAddress)}
              >
                <Feather name="copy" size={16} color={colors.gold} />
                <Text style={[styles.copyText, { color: colors.gold }]}>نسخ العنوان</Text>
              </TouchableOpacity>
            </View>

            <GoldInput
              label="المبلغ (USD)"
              placeholder="أدخل المبلغ"
              value={depositAmount}
              onChangeText={setDepositAmount}
              keyboardType="numeric"
            />

            <GoldInput
              label="معرف المعاملة (Transaction Hash)"
              placeholder="أدخل TX Hash"
              value={txHash}
              onChangeText={setTxHash}
              autoCapitalize="none"
            />

            <View style={[styles.noteBox, { backgroundColor: "rgba(245,158,11,0.1)", borderColor: colors.warning }]}>
              <Feather name="info" size={16} color={colors.warning} />
              <Text style={[styles.noteText, { color: colors.warning }]}>
                أرسل المبلغ إلى العنوان أعلاه وأدخل TX Hash لتأكيد الإيداع. سيتم مراجعته خلال 24 ساعة.
              </Text>
            </View>

            <GoldButton title="إرسال طلب الإيداع" onPress={handleDeposit} loading={depositing} />
          </ScrollView>
        </View>
      </Modal>

      {/* ═══════════════════════════════════════
          WITHDRAW FULL-SCREEN MODAL
      ═══════════════════════════════════════ */}
      <Modal
        visible={showWithdraw}
        animationType="slide"
        onRequestClose={() => setShowWithdraw(false)}
        statusBarTranslucent
      >
        <View style={[styles.modalScreen, { backgroundColor: colors.background }]}>
          {/* Header */}
          <View style={[styles.modalHeader, { borderBottomColor: colors.border, paddingTop: insets.top + 12 }]}>
            <TouchableOpacity onPress={() => setShowWithdraw(false)} style={styles.closeBtn}>
              <Feather name="x" size={22} color={colors.foreground} />
            </TouchableOpacity>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>سحب</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* Scrollable form */}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={[styles.modalContent, { paddingBottom: insets.bottom + 32 }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={[styles.formLabel, { color: colors.foreground }]}>اختر العملة</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.currencyRow}
            >
              {CURRENCIES.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.currencyBtn,
                    {
                      backgroundColor: withdrawCurrency === c ? colors.gold : colors.surface,
                      borderColor: withdrawCurrency === c ? colors.gold : colors.border,
                    },
                  ]}
                  onPress={() => setWithdrawCurrency(c)}
                >
                  <Text style={[styles.currencyText, { color: withdrawCurrency === c ? "#121212" : colors.foreground }]}>
                    {c}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <GoldInput
              label="المبلغ (USD)"
              placeholder="أدخل مبلغ السحب"
              value={withdrawAmount}
              onChangeText={setWithdrawAmount}
              keyboardType="numeric"
            />

            {(user?.balance ?? 0) > 0 && (
              <TouchableOpacity
                style={[styles.useAllBtn, { backgroundColor: colors.surface, borderColor: colors.gold }]}
                onPress={() => setWithdrawAmount(String(user?.balance ?? 0))}
              >
                <Feather name="zap" size={13} color={colors.gold} />
                <Text style={[styles.useAllText, { color: colors.gold }]}>
                  استخدام الرصيد كاملاً —{" "}
                  <Text style={{ fontFamily: "Inter_700Bold" }}>${user?.balance ?? 0}</Text>
                </Text>
              </TouchableOpacity>
            )}

            <GoldInput
              label="عنوان محفظتك"
              placeholder="أدخل عنوان محفظتك"
              value={withdrawWallet}
              onChangeText={setWithdrawWallet}
              autoCapitalize="none"
            />

            <View style={[styles.noteBox, { backgroundColor: "rgba(255,77,77,0.1)", borderColor: colors.destructive }]}>
              <Feather name="alert-circle" size={16} color={colors.destructive} />
              <Text style={[styles.noteText, { color: colors.destructive }]}>
                تأكد من صحة العنوان. المعاملات لا يمكن استرجاعها بعد التأكيد.
              </Text>
            </View>

            <GoldButton title="إرسال طلب السحب" onPress={handleWithdraw} loading={withdrawing} />
          </ScrollView>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  /* Balance card */
  balanceCard: {
    margin: 16,
    marginBottom: 0,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 20,
    gap: 14,
  },
  balanceMain: { alignItems: "center", gap: 4 },
  balanceTotalValue: {
    fontSize: 32,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.5,
  },
  balanceTotalLabel: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  balanceDivider: { height: 1 },
  balanceRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
  },
  balanceItem: { alignItems: "center", gap: 4, flex: 1 },
  balanceItemValue: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  balanceItemLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  balanceVDivider: { width: 1, height: 36 },

  /* Action buttons */
  actionRow: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 16,
    gap: 12,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
  },
  actionBtnText: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: "#121212",
  },

  /* History section */
  historyTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 4,
    textAlign: "right",
  },
  content: { padding: 16, gap: 12 },
  emptyState: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 40,
    alignItems: "center",
    gap: 12,
    marginTop: 8,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  txList: { gap: 10 },
  txItem: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  txIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  txMiddle: { flex: 1, alignItems: "flex-end" },
  txType: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  txDate: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  txRight: { alignItems: "flex-start", gap: 4 },
  txAmount: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 20,
  },
  statusText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
  },

  /* Full-screen modals */
  modalScreen: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
  },
  modalContent: {
    padding: 20,
    gap: 16,
  },
  formLabel: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    textAlign: "right",
  },

  /* Form elements */
  currencyRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 4,
  },
  currencyBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  currencyText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  walletBox: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 20,
    gap: 12,
    alignItems: "center",
  },
  walletLabel: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  walletAddress: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
    lineHeight: 20,
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  copyText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  noteBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  noteText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
    textAlign: "right",
  },
  useAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    marginTop: -8,
  },
  useAllText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
});
