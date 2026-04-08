import React, { useState, useEffect } from "react";
import {
  ActivityIndicator,
  Alert,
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

import { useColors } from "@/hooks/useColors";
import { useAuth } from "@/contexts/AuthContext";
import { GoldButton } from "@/components/GoldButton";
import type { StakingPlan, Stake } from "@workspace/api-client-react";
import {
  useGetStakingPlans,
  useGetStakes,
  useCreateStake,
  useCancelStake,
  getGetStakingPlansQueryKey,
  getGetStakesQueryKey,
} from "@workspace/api-client-react";

export default function InvestmentScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, updateUser, isLoading: authLoading } = useAuth();

  const [investTab, setInvestTab] = useState<"plans" | "myStakes">("plans");
  const [selectedPlan, setSelectedPlan] = useState<StakingPlan | null>(null);
  const [stakeAmount, setStakeAmount] = useState("");
  const [showStakeModal, setShowStakeModal] = useState(false);
  const [showDisclaimerModal, setShowDisclaimerModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelStakeId, setCancelStakeId] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/auth/login");
    }
  }, [user, authLoading]);

  const {
    data: plans,
    isLoading: plansLoading,
    refetch: refetchPlans,
  } = useGetStakingPlans({
    query: { enabled: !!user, queryKey: getGetStakingPlansQueryKey() },
  });

  const {
    data: stakes,
    isLoading: stakesLoading,
    refetch: refetchStakes,
  } = useGetStakes({
    query: { enabled: !!user, queryKey: getGetStakesQueryKey() },
  });

  const { mutateAsync: createStake, isPending: creating } = useCreateStake();
  const { mutateAsync: cancelStake, isPending: cancelling } = useCancelStake();

  function handlePlanPress(plan: StakingPlan) {
    setSelectedPlan(plan);
    setStakeAmount("");
    setShowDisclaimerModal(true);
  }

  function handleConfirmDisclaimer() {
    setShowDisclaimerModal(false);
    setShowStakeModal(true);
  }

  async function handleStake() {
    if (!selectedPlan || !stakeAmount) return;
    const amount = parseFloat(stakeAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert("خطأ", "أدخل مبلغاً صحيحاً");
      return;
    }
    try {
      await createStake({ data: { planId: selectedPlan.id, amount, disclaimerAccepted: true } });
      setShowStakeModal(false);
      setSelectedPlan(null);
      setStakeAmount("");
      if (user) {
        updateUser({
          ...user,
          balance: (user.balance || 0) - amount,
          totalInvested: (user.totalInvested || 0) + amount,
        });
      }
      refetchStakes();
      setInvestTab("myStakes");
      Alert.alert("تم الاستثمار", `تم تفعيل استثمارك في خطة ${selectedPlan.name} فوراً ✓`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "فشل إنشاء الاستثمار";
      Alert.alert("خطأ", message);
    }
  }

  async function handleCancelStake() {
    if (!cancelStakeId) return;
    const stakeToCancel = activeStakes.find((s) => s.id === cancelStakeId);
    try {
      await cancelStake({ id: cancelStakeId });
      setShowCancelModal(false);
      setCancelStakeId(null);
      if (user && stakeToCancel) {
        updateUser({
          ...user,
          balance: (user.balance || 0) + stakeToCancel.amount,
          totalInvested: Math.max(0, (user.totalInvested || 0) - stakeToCancel.amount),
        });
      }
      refetchStakes();
      Alert.alert("تم الإلغاء", "تم إلغاء الاستثمار وإعادة رأس المال إلى رصيدك");
    } catch {
      Alert.alert("خطأ", "فشل إلغاء الاستثمار");
    }
  }

  const activeStakes = (stakes || []).filter((s) => s.status === "active");
  const pendingStakes = (stakes || []).filter((s) => s.status === "pending");
  const completedStakes = (stakes || []).filter((s) => s.status === "completed");

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Tab Toggle */}
      <View style={[styles.toggleRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.toggleBtn, investTab === "plans" && { backgroundColor: colors.gold }]}
          onPress={() => setInvestTab("plans")}
        >
          <Feather name="grid" size={14} color={investTab === "plans" ? "#121212" : colors.mutedForeground} />
          <Text style={[styles.toggleText, { color: investTab === "plans" ? "#121212" : colors.mutedForeground }]}>
            الخطط المتاحة
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.toggleBtn, investTab === "myStakes" && { backgroundColor: colors.gold }]}
          onPress={() => setInvestTab("myStakes")}
        >
          <Feather name="trending-up" size={14} color={investTab === "myStakes" ? "#121212" : colors.mutedForeground} />
          <Text style={[styles.toggleText, { color: investTab === "myStakes" ? "#121212" : colors.mutedForeground }]}>
            استثماراتي ({activeStakes.length + pendingStakes.length + completedStakes.length})
          </Text>
        </TouchableOpacity>
      </View>

    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={[
        styles.content,
        {
          paddingBottom:
            Platform.OS === "web" ? 120 : insets.bottom + 90,
        },
      ]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={plansLoading || stakesLoading}
          onRefresh={() => { refetchPlans(); refetchStakes(); }}
          tintColor={colors.gold}
        />
      }
    >
      {investTab === "plans" && plansLoading && (
        <ActivityIndicator color={colors.gold} size="large" />
      )}
      {investTab === "plans" && !plansLoading && (
        <View style={styles.plansGrid}>
          {(plans || []).map((plan: StakingPlan) => (
            <TouchableOpacity
              key={plan.id}
              style={[
                styles.planCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
              onPress={() => handlePlanPress(plan)}
              testID={`plan-card-${plan.id}`}
            >
              <View style={[styles.planBadge, { backgroundColor: "rgba(212,175,55,0.15)" }]}>
                <Text style={[styles.planDuration, { color: colors.gold }]}>
                  {plan.durationDays} يوم
                </Text>
              </View>
              <Text style={[styles.planName, { color: colors.foreground }]}>
                {plan.name}
              </Text>
              <View style={styles.planApyRow}>
                <Text style={[styles.planApyLabel, { color: colors.mutedForeground }]}>
                  العائد السنوي
                </Text>
                <Text style={[styles.planApy, { color: colors.success }]}>
                  {plan.apyRate}%
                </Text>
              </View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <Text style={[styles.planMin, { color: colors.mutedForeground }]}>
                الحد الأدنى: ${plan.minAmount}
              </Text>
              <GoldButton
                title="استثمر الآن"
                onPress={() => handlePlanPress(plan)}
                style={{ marginTop: 8 }}
              />
            </TouchableOpacity>
          ))}
        </View>
      )}

      {investTab === "myStakes" && stakesLoading && (
        <ActivityIndicator color={colors.gold} />
      )}
      {investTab === "myStakes" && !stakesLoading && activeStakes.length === 0 && pendingStakes.length === 0 && completedStakes.length === 0 && (
        <View style={[styles.emptyState, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather name="trending-up" size={32} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            لا توجد استثمارات نشطة
          </Text>
        </View>
      )}

      {/* Pending Stakes — awaiting admin approval */}
      {investTab === "myStakes" && !stakesLoading && pendingStakes.length > 0 && (
        <>
          <Text style={[styles.completedHeader, { color: "#F59E0B" }]}>
            بانتظار الموافقة ({pendingStakes.length})
          </Text>
          {pendingStakes.map((stake: Stake) => (
            <View
              key={stake.id}
              style={[styles.stakeCard, { backgroundColor: colors.card, borderColor: "#F59E0B44" }]}
            >
              <View style={styles.stakeHeader}>
                <View style={[styles.completedBadge, { backgroundColor: "#F59E0B20" }]}>
                  <Feather name="clock" size={13} color="#F59E0B" />
                  <Text style={[styles.completedBadgeText, { color: "#F59E0B" }]}>قيد المراجعة</Text>
                </View>
                <Text style={[styles.stakeName, { color: colors.foreground }]}>
                  {stake.planName}
                </Text>
              </View>
              <View style={styles.stakeDetails}>
                <View style={styles.stakeDetailRow}>
                  <Text style={[styles.stakeDetailValue, { color: colors.gold }]}>
                    ${stake.amount.toLocaleString("en")}
                  </Text>
                  <Text style={[styles.stakeDetailLabel, { color: colors.mutedForeground }]}>المبلغ</Text>
                </View>
                <View style={styles.stakeDetailRow}>
                  <Text style={[styles.stakeDetailValue, { color: "#10B981" }]}>
                    ${stake.expectedProfit.toFixed(2)}
                  </Text>
                  <Text style={[styles.stakeDetailLabel, { color: colors.mutedForeground }]}>الربح المتوقع</Text>
                </View>
                <View style={styles.stakeDetailRow}>
                  <Text style={[styles.stakeDetailValue, { color: colors.foreground }]}>
                    {stake.durationDays}د
                  </Text>
                  <Text style={[styles.stakeDetailLabel, { color: colors.mutedForeground }]}>المدة</Text>
                </View>
              </View>
              <View style={[styles.progressBar, { backgroundColor: colors.border }]}>
                <View style={[styles.progressFill, { backgroundColor: "#F59E0B40", width: "100%" }]} />
              </View>
            </View>
          ))}
        </>
      )}

      {investTab === "myStakes" && !stakesLoading && activeStakes.length > 0 && (
        <>
          {activeStakes.map((stake: Stake) => {
            const endDate = new Date(stake.endDate);
            const daysLeft = Math.max(
              0,
              Math.ceil((endDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
            );
            return (
              <View
                key={stake.id}
                style={[
                  styles.stakeCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.stakeHeader}>
                  <TouchableOpacity
                    onPress={() => {
                      setCancelStakeId(stake.id);
                      setShowCancelModal(true);
                    }}
                    style={[styles.cancelBtn, { borderColor: colors.destructive }]}
                  >
                    <Text style={[styles.cancelBtnText, { color: colors.destructive }]}>
                      إلغاء
                    </Text>
                  </TouchableOpacity>
                  <Text style={[styles.stakeName, { color: colors.foreground }]}>
                    {stake.planName}
                  </Text>
                </View>
                <View style={styles.stakeDetails}>
                  <View style={styles.stakeDetailRow}>
                    <Text style={[styles.stakeDetailValue, { color: colors.gold }]}>
                      ${stake.amount.toLocaleString("en")}
                    </Text>
                    <Text style={[styles.stakeDetailLabel, { color: colors.mutedForeground }]}>
                      المبلغ المستثمر
                    </Text>
                  </View>
                  <View style={styles.stakeDetailRow}>
                    <Text style={[styles.stakeDetailValue, { color: colors.success }]}>
                      ${stake.expectedProfit.toFixed(2)}
                    </Text>
                    <Text style={[styles.stakeDetailLabel, { color: colors.mutedForeground }]}>
                      الربح المتوقع
                    </Text>
                  </View>
                  <View style={styles.stakeDetailRow}>
                    <Text style={[styles.stakeDetailValue, { color: colors.foreground }]}>
                      {daysLeft} يوم
                    </Text>
                    <Text style={[styles.stakeDetailLabel, { color: colors.mutedForeground }]}>
                      متبقي
                    </Text>
                  </View>
                </View>
                <View style={[styles.progressBar, { backgroundColor: colors.border }]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: colors.gold,
                        width: `${Math.min(100, 100 - (daysLeft / stake.durationDays) * 100)}%`,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </>
      )}

      {/* Completed Stakes */}
      {investTab === "myStakes" && !stakesLoading && completedStakes.length > 0 && (
        <>
          <Text style={[styles.completedHeader, { color: colors.mutedForeground }]}>
            الاستثمارات المكتملة ({completedStakes.length})
          </Text>
          {completedStakes.map((stake: Stake) => (
            <View
              key={stake.id}
              style={[styles.stakeCard, { backgroundColor: colors.card, borderColor: "#10B981" + "44", opacity: 0.85 }]}
            >
              <View style={styles.stakeHeader}>
                <View style={styles.completedBadge}>
                  <Feather name="check-circle" size={13} color="#10B981" />
                  <Text style={styles.completedBadgeText}>مكتمل</Text>
                </View>
                <Text style={[styles.stakeName, { color: colors.foreground }]}>
                  {stake.planName}
                </Text>
              </View>
              <View style={styles.stakeDetails}>
                <View style={styles.stakeDetailRow}>
                  <Text style={[styles.stakeDetailValue, { color: colors.gold }]}>
                    ${stake.amount.toLocaleString("en")}
                  </Text>
                  <Text style={[styles.stakeDetailLabel, { color: colors.mutedForeground }]}>المبلغ</Text>
                </View>
                <View style={styles.stakeDetailRow}>
                  <Text style={[styles.stakeDetailValue, { color: "#10B981" }]}>
                    +${stake.expectedProfit.toFixed(2)}
                  </Text>
                  <Text style={[styles.stakeDetailLabel, { color: colors.mutedForeground }]}>الربح</Text>
                </View>
                <View style={styles.stakeDetailRow}>
                  <Text style={[styles.stakeDetailValue, { color: colors.foreground }]}>
                    {stake.durationDays}د
                  </Text>
                  <Text style={[styles.stakeDetailLabel, { color: colors.mutedForeground }]}>المدة</Text>
                </View>
              </View>
              <View style={[styles.progressBar, { backgroundColor: colors.border }]}>
                <View style={[styles.progressFill, { backgroundColor: "#10B981", width: "100%" }]} />
              </View>
            </View>
          ))}
        </>
      )}

    </ScrollView>

      <Modal visible={showDisclaimerModal} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={[styles.modal, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.warningIcon}>
              <Feather name="alert-triangle" size={36} color={colors.warning} />
            </View>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              تنبيه هام
            </Text>
            <Text style={[styles.modalText, { color: colors.mutedForeground }]}>
              تنبيه: العوائد تقديرية وغير مضمونة. الاستثمار في العملات الرقمية ينطوي على مخاطر عالية. لا تستثمر أكثر مما يمكنك تحمل خسارته.
            </Text>
            <View style={styles.modalButtons}>
              <GoldButton
                title="أفهم وأوافق"
                onPress={handleConfirmDisclaimer}
              />
              <GoldButton
                title="إلغاء"
                onPress={() => setShowDisclaimerModal(false)}
                variant="outline"
              />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showStakeModal} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={[styles.modal, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              استثمار في {selectedPlan?.name}
            </Text>
            <View style={styles.planInfo}>
              <Text style={[styles.planInfoText, { color: colors.mutedForeground }]}>
                المدة: {selectedPlan?.durationDays} يوم | العائد: {selectedPlan?.apyRate}% سنوياً
              </Text>
            </View>
            <TextInput
              style={[
                styles.amountInput,
                { backgroundColor: colors.surface, borderColor: colors.border, color: colors.foreground },
              ]}
              placeholder={`الحد الأدنى: $${selectedPlan?.minAmount}`}
              placeholderTextColor={colors.mutedForeground}
              value={stakeAmount}
              onChangeText={setStakeAmount}
              keyboardType="numeric"
            />
            {(user?.balance ?? 0) > 0 && (
              <TouchableOpacity
                style={[styles.useAllBtn, { backgroundColor: colors.surface, borderColor: colors.gold }]}
                onPress={() => setStakeAmount(String(user?.balance ?? 0))}
              >
                <Feather name="zap" size={13} color={colors.gold} />
                <Text style={[styles.useAllText, { color: colors.gold }]}>
                  استثمار الرصيد كاملاً —{" "}
                  <Text style={{ fontFamily: "Inter_700Bold" }}>${user?.balance ?? 0}</Text>
                </Text>
              </TouchableOpacity>
            )}
            {stakeAmount && selectedPlan ? (
              <Text style={[styles.profitEstimate, { color: colors.success }]}>
                الربح المتوقع: $
                {(
                  (parseFloat(stakeAmount) * selectedPlan.apyRate * selectedPlan.durationDays) /
                  (365 * 100)
                ).toFixed(2)}
              </Text>
            ) : null}
            <View style={styles.modalButtons}>
              <GoldButton
                title="تأكيد الاستثمار"
                onPress={handleStake}
                loading={creating}
              />
              <GoldButton
                title="إلغاء"
                onPress={() => setShowStakeModal(false)}
                variant="outline"
              />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showCancelModal} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={[styles.modal, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="alert-circle" size={36} color={colors.destructive} />
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              إلغاء الاستثمار
            </Text>
            <Text style={[styles.modalText, { color: colors.mutedForeground }]}>
              عند إلغاء الاستثمار، ستسترد رأس المال فقط دون الأرباح المتوقعة.
            </Text>
            <View style={styles.modalButtons}>
              <GoldButton
                title="تأكيد الإلغاء"
                onPress={handleCancelStake}
                loading={cancelling}
                variant="danger"
              />
              <GoldButton
                title="العودة"
                onPress={() => setShowCancelModal(false)}
                variant="outline"
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, gap: 20 },
  toggleRow: {
    flexDirection: "row",
    margin: 16,
    marginBottom: 0,
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  toggleBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
  },
  toggleText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  pageTitle: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    textAlign: "right",
  },
  plansGrid: { gap: 16 },
  planCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  planBadge: {
    alignSelf: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
  },
  planDuration: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
  },
  planName: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    textAlign: "right",
  },
  planApyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  planApy: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
  },
  planApyLabel: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  divider: { height: 1 },
  planMin: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "right",
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    textAlign: "right",
    marginTop: 8,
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
  stakeCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 16,
  },
  stakeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  stakeName: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  cancelBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  cancelBtnText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  stakeDetails: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  stakeDetailRow: { alignItems: "center", gap: 4 },
  stakeDetailValue: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  stakeDetailLabel: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  progressBar: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 2,
  },

  completedHeader: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    textAlign: "right",
    marginBottom: 10,
    marginTop: 4,
  },
  completedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#10B98120",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  completedBadgeText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: "#10B981",
  },

  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  modal: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    gap: 16,
    alignItems: "center",
  },
  warningIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "rgba(245,158,11,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
  },
  modalText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
  },
  planInfo: { alignItems: "center" },
  planInfoText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  amountInput: {
    width: "100%",
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  profitEstimate: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  modalButtons: {
    width: "100%",
    gap: 12,
  },
  useAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "center",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  useAllText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
});
