import { Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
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
import * as ImagePicker from "expo-image-picker";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/contexts/AuthContext";
import { useColors } from "@/hooks/useColors";

type Section = "overview" | "transactions" | "users" | "stakes" | "settings" | "notifications" | "messages";

const SECTIONS: { id: Section; label: string; icon: string }[] = [
  { id: "overview",       label: "نظرة عامة",  icon: "bar-chart-2"   },
  { id: "transactions",   label: "الطلبات",    icon: "list"           },
  { id: "users",          label: "المستخدمون", icon: "users"          },
  { id: "stakes",         label: "الاستثمارات", icon: "trending-up"   },
  { id: "messages",       label: "الرسائل",    icon: "message-square" },
  { id: "notifications",  label: "الإشعارات",  icon: "bell"           },
  { id: "settings",       label: "الإعدادات",  icon: "settings"       },
];

type TxStatus = "pending" | "approved" | "rejected" | "cancelled";

interface AdminTransaction {
  id: string; type: string; amount: number; status: TxStatus; currency: string;
  createdAt: string; userId?: string; txHash?: string | null; walletAddress?: string | null;
  proofImageUrl?: string | null;
}
interface AdminUser {
  id: string; fullName: string; phone: string; balance: number;
  totalInvested: number; totalProfit: number; isAdmin: boolean;
  referralCode?: string; profitBonus: number; createdAt: string;
}
interface AdminStake {
  id: string; userId: string; userName: string; userPhone: string;
  planName: string; amount: number; currency: string; expectedProfit: number;
  apyRate: number; durationDays: number; status: string;
  startDate: string; endDate: string; createdAt: string;
}
interface AdminSettings {
  usdtWallet: string; btcWallet: string; ethWallet: string; goldWallet: string;
  minDeposit: number; overrideGoldPrice: number | null;
  referralCommissionRate: number;
  supportWhatsapp: string; supportTelegram: string;
  telegramBotToken: string; adminTelegramId: string;
  depositInstructionImage: string;
}

interface DirectMessage {
  id: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  userId: string | null;
  userFullName: string;
  userPhone: string;
}

function StatusBadge({ status }: { status: string }) {
  const colors = useColors();
  const map: Record<string, { label: string; color: string }> = {
    pending:   { label: "معلق",    color: "#F59E0B" },
    approved:  { label: "مقبول",   color: "#10B981" },
    active:    { label: "نشط",     color: "#10B981" },
    rejected:  { label: "مرفوض",   color: "#EF4444" },
    cancelled: { label: "ملغي",    color: colors.mutedForeground },
    completed: { label: "مكتمل ✓", color: colors.gold },
  };
  const { label, color } = map[status] ?? { label: status, color: colors.mutedForeground };
  return (
    <View style={[styles.badge, { backgroundColor: color + "22" }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

function TypeLabel({ type }: { type: string }) {
  const map: Record<string, string> = {
    deposit: "إيداع", withdrawal: "سحب", stake: "استثمار",
    profit: "أرباح", commission: "عمولة", reward: "ربح استثمار",
  };
  return <>{map[type] ?? type}</>;
}

function SectionTab({ section, active, onPress }: { section: typeof SECTIONS[0]; active: boolean; onPress: () => void }) {
  const colors = useColors();
  return (
    <TouchableOpacity
      style={[styles.tab, active && { borderBottomColor: colors.gold, borderBottomWidth: 2 }]}
      onPress={onPress}
    >
      <Feather name={section.icon as never} size={16} color={active ? colors.gold : colors.mutedForeground} />
      <Text style={[styles.tabLabel, { color: active ? colors.gold : colors.mutedForeground }]}>
        {section.label}
      </Text>
    </TouchableOpacity>
  );
}

export default function AdminScreen() {
  const colors = useColors();
  const { user, token } = useAuth();
  const qc = useQueryClient();
  const [section, setSection] = useState<Section>("overview");
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [editUser, setEditUser] = useState<AdminUser | null>(null);
  const [editBalance, setEditBalance] = useState("");
  const [editProfit, setEditProfit] = useState("");
  const [settingsForm, setSettingsForm] = useState<Partial<AdminSettings>>({});
  const [savingSettings, setSavingSettings] = useState(false);
  const [stakeFilter, setStakeFilter] = useState<"all" | "pending" | "approved" | "cancelled" | "completed">("all");
  const [notifUserId, setNotifUserId] = useState("");
  const [notifTitle, setNotifTitle] = useState("");
  const [notifMessage, setNotifMessage] = useState("");
  const [notifType, setNotifType] = useState<"info" | "success" | "warning" | "error">("info");
  const [sendingNotif, setSendingNotif] = useState(false);
  const [uploadingQR, setUploadingQR] = useState(false);
  const [markingMsgId, setMarkingMsgId] = useState<string | null>(null);

  const base = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;

  function authHeaders() {
    return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  }

  async function handleUploadQR() {
    if (Platform.OS !== "web") {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("إذن مطلوب", "يجب السماح بالوصول إلى معرض الصور");
        return;
      }
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.9,
      exif: false,
    });
    if (result.canceled || !result.assets.length) return;
    const asset = result.assets[0];

    try {
      setUploadingQR(true);
      // Get signed upload URL from server
      const sigRes = await fetch(`${base}/api/upload/deposit-proof/signed-url`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!sigRes.ok) throw new Error("فشل الحصول على رابط الرفع");
      const { signedUrl, publicUrl } = await sigRes.json() as { signedUrl: string; publicUrl: string };

      // Upload directly to Supabase Storage as blob
      const blob = await fetch(asset.uri).then((r) => r.blob());
      const upRes = await fetch(signedUrl, {
        method: "PUT",
        headers: { "Content-Type": "image/jpeg" },
        body: blob,
      });
      if (!upRes.ok) throw new Error("فشل رفع الصورة إلى التخزين");

      setSettingsForm((p) => ({ ...p, depositInstructionImage: publicUrl }));
      Alert.alert("تم ✓", "تم رفع الصورة — اضغط «حفظ الإعدادات» لتطبيقها");
    } catch (e: unknown) {
      Alert.alert("خطأ", e instanceof Error ? e.message : "فشل الرفع");
    } finally {
      setUploadingQR(false);
    }
  }

  const { data: transactions = [], refetch: refetchTx, isLoading: loadingTx } = useQuery<AdminTransaction[]>({
    queryKey: ["admin-transactions"],
    enabled: user?.isAdmin === true,
    queryFn: async () => {
      const r = await fetch(`${base}/api/admin/transactions`, { headers: authHeaders() });
      if (!r.ok) throw new Error("فشل تحميل المعاملات");
      return r.json();
    },
  });

  const { data: users = [], refetch: refetchUsers, isLoading: loadingUsers } = useQuery<AdminUser[]>({
    queryKey: ["admin-users"],
    enabled: user?.isAdmin === true,
    queryFn: async () => {
      const r = await fetch(`${base}/api/admin/users`, { headers: authHeaders() });
      if (!r.ok) throw new Error("فشل تحميل المستخدمين");
      return r.json();
    },
  });

  const { data: stakes = [], refetch: refetchStakes, isLoading: loadingStakes } = useQuery<AdminStake[]>({
    queryKey: ["admin-stakes"],
    enabled: user?.isAdmin === true,
    queryFn: async () => {
      const r = await fetch(`${base}/api/admin/stakes`, { headers: authHeaders() });
      if (!r.ok) throw new Error("فشل تحميل الاستثمارات");
      return r.json();
    },
  });

  const { data: adminSettings, refetch: refetchSettings } = useQuery<AdminSettings>({
    queryKey: ["admin-settings-full"],
    enabled: user?.isAdmin === true && section === "settings",
    queryFn: async () => {
      const r = await fetch(`${base}/api/admin/settings-full`, { headers: authHeaders() });
      if (!r.ok) throw new Error("فشل تحميل الإعدادات");
      const data = await r.json() as AdminSettings;
      setSettingsForm(data);
      return data;
    },
  });

  const { data: directMessages = [], refetch: refetchMessages, isLoading: loadingMessages } = useQuery<DirectMessage[]>({
    queryKey: ["admin-messages"],
    enabled: user?.isAdmin === true && section === "messages",
    queryFn: async () => {
      const r = await fetch(`${base}/api/admin/messages`, { headers: authHeaders() });
      if (!r.ok) throw new Error("فشل تحميل الرسائل");
      return r.json();
    },
  });

  async function handleMarkMessageRead(id: string) {
    try {
      setMarkingMsgId(id);
      await fetch(`${base}/api/admin/messages/${id}/read`, {
        method: "PATCH",
        headers: authHeaders(),
      });
      refetchMessages();
    } catch {
      Alert.alert("خطأ", "فشل تحديث حالة الرسالة");
    } finally {
      setMarkingMsgId(null);
    }
  }

  if (!user?.isAdmin) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Feather name="lock" size={48} color={colors.mutedForeground} />
        <Text style={[styles.noAccessText, { color: colors.mutedForeground }]}>غير مصرح لك بالوصول</Text>
      </View>
    );
  }

  const pending = transactions.filter((t) => t.status === "pending");

  async function handleTxAction(txId: string, action: "approve" | "reject") {
    setActionLoading(txId + action);
    try {
      const r = await fetch(`${base}/api/transactions/${txId}/${action}`, {
        method: "POST", headers: authHeaders(),
      });
      if (!r.ok) {
        const b = await r.json().catch(() => ({})) as { error?: string };
        throw new Error(b.error ?? "فشلت العملية");
      }
      await Promise.all([refetchTx(), refetchUsers()]);
    } catch (err) {
      Alert.alert("خطأ", err instanceof Error ? err.message : "فشلت العملية");
    } finally {
      setActionLoading(null);
    }
  }

  async function handleEditUserSave() {
    if (!editUser) return;
    const balance = parseFloat(editBalance);
    const totalProfit = parseFloat(editProfit);
    if (isNaN(balance) || balance < 0) {
      Alert.alert("خطأ", "أدخل رصيداً صحيحاً");
      return;
    }
    setActionLoading("editUser");
    try {
      const r = await fetch(`${base}/api/admin/users/${editUser.id}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ balance, totalProfit: isNaN(totalProfit) ? undefined : totalProfit }),
      });
      if (!r.ok) throw new Error("فشل تعديل المستخدم");
      await refetchUsers();
      setEditUser(null);
    } catch (err) {
      Alert.alert("خطأ", err instanceof Error ? err.message : "فشل التعديل");
    } finally {
      setActionLoading(null);
    }
  }

  async function handleSaveSettings() {
    setSavingSettings(true);
    try {
      const r = await fetch(`${base}/api/admin/settings`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({
          ...settingsForm,
          overrideGoldPrice: settingsForm.overrideGoldPrice
            ? Number(settingsForm.overrideGoldPrice)
            : null,
          minDeposit: settingsForm.minDeposit ? Number(settingsForm.minDeposit) : undefined,
        }),
      });
      if (!r.ok) throw new Error("فشل حفظ الإعدادات");
      Alert.alert("تم", "تم حفظ الإعدادات بنجاح");
      await refetchSettings();
    } catch (err) {
      Alert.alert("خطأ", err instanceof Error ? err.message : "فشل الحفظ");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSendNotification() {
    if (!notifUserId || !notifTitle.trim() || !notifMessage.trim()) {
      Alert.alert("خطأ", "اختر المستخدم وأدخل العنوان والرسالة");
      return;
    }
    setSendingNotif(true);
    try {
      const r = await fetch(`${base}/api/admin/notifications`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ userId: notifUserId, title: notifTitle.trim(), message: notifMessage.trim(), type: notifType }),
      });
      if (!r.ok) throw new Error("فشل إرسال الإشعار");
      setNotifTitle("");
      setNotifMessage("");
      setNotifUserId("");
      Alert.alert("تم", "تم إرسال الإشعار بنجاح");
    } catch (err) {
      Alert.alert("خطأ", err instanceof Error ? err.message : "فشل الإرسال");
    } finally {
      setSendingNotif(false);
    }
  }

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([refetchTx(), refetchUsers(), refetchStakes()]);
    setRefreshing(false);
  }

  const filteredStakes = stakeFilter === "all" ? stakes : stakes.filter((s) => s.status === stakeFilter);

  const totalUsers = users.length;
  const totalBalance = users.reduce((a, u) => a + u.balance, 0);
  const totalInvested = users.reduce((a, u) => a + u.totalInvested, 0);
  const activeStakes = stakes.filter((s) => s.status === "approved").length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Section Tab Bar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[styles.tabBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}
        contentContainerStyle={styles.tabBarContent}
      >
        {SECTIONS.map((s) => (
          <SectionTab key={s.id} section={s} active={section === s.id} onPress={() => setSection(s.id)} />
        ))}
      </ScrollView>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.gold} />}
      >
        {/* Header */}
        <View style={styles.pageHeader}>
          <Feather name="shield" size={22} color={colors.gold} />
          <Text style={[styles.pageTitle, { color: colors.gold }]}>لوحة الإدارة</Text>
        </View>

        {/* ───────────── OVERVIEW ───────────── */}
        {section === "overview" && (
          <>
            <View style={styles.statsGrid}>
              {[
                { label: "المستخدمون",      value: totalUsers,                         icon: "users",       color: "#818CF8" },
                { label: "الطلبات المعلقة", value: pending.length,                     icon: "clock",       color: "#F59E0B" },
                { label: "الاستثمارات النشطة", value: activeStakes,                     icon: "trending-up", color: "#10B981" },
                { label: "إجمالي الأرصدة",  value: "$" + totalBalance.toFixed(0),     icon: "dollar-sign", color: colors.gold },
                { label: "إجمالي المستثمر", value: "$" + totalInvested.toFixed(0),    icon: "layers",      color: "#34D399" },
                { label: "إجمالي المعاملات", value: transactions.length,               icon: "list",        color: "#60A5FA" },
              ].map((s) => (
                <View key={s.label} style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Feather name={s.icon as never} size={18} color={s.color} />
                  <Text style={[styles.statValue, { color: s.color }]}>{s.value}</Text>
                  <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{s.label}</Text>
                </View>
              ))}
            </View>

            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>الطلبات المعلقة ({pending.length})</Text>
            {pending.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Feather name="check-circle" size={28} color="#10B981" />
                <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>لا توجد طلبات معلقة</Text>
              </View>
            ) : (
              pending.slice(0, 5).map((tx) => <TxCard key={tx.id} tx={tx} colors={colors} actionLoading={actionLoading} onAction={handleTxAction} />)
            )}
          </>
        )}

        {/* ───────────── TRANSACTIONS ───────────── */}
        {section === "transactions" && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>الطلبات المعلقة ({pending.length})</Text>
            {loadingTx ? (
              <ActivityIndicator color={colors.gold} style={{ marginVertical: 24 }} />
            ) : pending.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Feather name="check-circle" size={28} color="#10B981" />
                <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>لا توجد طلبات معلقة</Text>
              </View>
            ) : (
              pending.map((tx) => <TxCard key={tx.id} tx={tx} colors={colors} actionLoading={actionLoading} onAction={handleTxAction} />)
            )}

            <Text style={[styles.sectionTitle, { color: colors.foreground, marginTop: 16 }]}>
              جميع المعاملات ({transactions.length})
            </Text>
            {transactions.map((tx) => (
              <View key={tx.id} style={[styles.txRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.txType, { color: colors.foreground }]}>
                    <TypeLabel type={tx.type} />{"  "}
                    <Text style={{ color: colors.gold }}>{tx.amount.toFixed(2)} {tx.currency}</Text>
                  </Text>
                  <Text style={[styles.txDate, { color: colors.mutedForeground }]}>
                    {new Date(tx.createdAt).toLocaleDateString("ar-SA")}
                  </Text>
                </View>
                <StatusBadge status={tx.status} />
              </View>
            ))}
          </>
        )}

        {/* ───────────── USERS ───────────── */}
        {section === "users" && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              المستخدمون ({users.length})
            </Text>
            {loadingUsers ? (
              <ActivityIndicator color={colors.gold} style={{ marginVertical: 24 }} />
            ) : users.map((u) => (
              <View key={u.id} style={[styles.userCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.userHeader}>
                  <View style={[styles.userAvatar, { backgroundColor: colors.gold + "22" }]}>
                    <Text style={[styles.userAvatarText, { color: colors.gold }]}>
                      {(u.fullName || "?").charAt(0)}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.userName, { color: colors.foreground }]}>{u.fullName || "—"}</Text>
                    <Text style={[styles.userPhone, { color: colors.mutedForeground }]}>{u.phone || "—"}</Text>
                  </View>
                  {u.isAdmin && (
                    <View style={[styles.badge, { backgroundColor: colors.gold + "22" }]}>
                      <Text style={[styles.badgeText, { color: colors.gold }]}>مدير</Text>
                    </View>
                  )}
                </View>
                <View style={styles.userStats}>
                  {[
                    { label: "الرصيد",    value: "$" + u.balance.toFixed(2) },
                    { label: "المستثمر",  value: "$" + u.totalInvested.toFixed(2) },
                    { label: "الأرباح",   value: "$" + u.totalProfit.toFixed(2) },
                  ].map((s) => (
                    <View key={s.label} style={styles.userStatItem}>
                      <Text style={[styles.userStatValue, { color: colors.gold }]}>{s.value}</Text>
                      <Text style={[styles.userStatLabel, { color: colors.mutedForeground }]}>{s.label}</Text>
                    </View>
                  ))}
                </View>
                <TouchableOpacity
                  style={[styles.editBtn, { borderColor: colors.gold }]}
                  onPress={() => {
                    setEditUser(u);
                    setEditBalance(String(u.balance));
                    setEditProfit(String(u.totalProfit));
                  }}
                >
                  <Feather name="edit-2" size={14} color={colors.gold} />
                  <Text style={[styles.editBtnText, { color: colors.gold }]}>تعديل الرصيد</Text>
                </TouchableOpacity>
              </View>
            ))}
          </>
        )}

        {/* ───────────── STAKES ───────────── */}
        {section === "stakes" && (
          <>
            <View style={styles.filterRow}>
              {(["all", "pending", "approved", "completed", "cancelled"] as const).map((f) => (
                <TouchableOpacity
                  key={f}
                  style={[styles.filterBtn, stakeFilter === f && { backgroundColor: colors.gold + "33", borderColor: colors.gold }]}
                  onPress={() => setStakeFilter(f)}
                >
                  <Text style={[styles.filterBtnText, { color: stakeFilter === f ? colors.gold : colors.mutedForeground }]}>
                    {{ all: "الكل", pending: "معلق", approved: "نشط", completed: "مكتمل", cancelled: "ملغي" }[f]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              الاستثمارات ({filteredStakes.length})
            </Text>

            {loadingStakes ? (
              <ActivityIndicator color={colors.gold} style={{ marginVertical: 24 }} />
            ) : filteredStakes.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Feather name="inbox" size={28} color={colors.mutedForeground} />
                <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>لا توجد استثمارات</Text>
              </View>
            ) : (
              filteredStakes.map((s) => (
                <View key={s.id} style={[styles.stakeCard, { backgroundColor: colors.card, borderColor: s.status === "pending" ? "#F59E0B44" : colors.border }]}>
                  <View style={styles.stakeHeader}>
                    <StatusBadge status={s.status} />
                    <Text style={[styles.stakePlan, { color: colors.foreground }]}>{s.planName}</Text>
                  </View>
                  <Text style={[styles.stakeUser, { color: colors.mutedForeground }]}>
                    <Feather name="user" size={12} color={colors.mutedForeground} /> {s.userName}
                  </Text>
                  <View style={styles.stakeNumbers}>
                    <View style={styles.stakeNumItem}>
                      <Text style={[styles.stakeNumValue, { color: colors.gold }]}>{s.amount.toFixed(2)} {s.currency}</Text>
                      <Text style={[styles.stakeNumLabel, { color: colors.mutedForeground }]}>المبلغ</Text>
                    </View>
                    <View style={styles.stakeNumItem}>
                      <Text style={[styles.stakeNumValue, { color: "#10B981" }]}>{s.apyRate}%</Text>
                      <Text style={[styles.stakeNumLabel, { color: colors.mutedForeground }]}>APY</Text>
                    </View>
                    <View style={styles.stakeNumItem}>
                      <Text style={[styles.stakeNumValue, { color: colors.foreground }]}>{s.durationDays} يوم</Text>
                      <Text style={[styles.stakeNumLabel, { color: colors.mutedForeground }]}>المدة</Text>
                    </View>
                    <View style={styles.stakeNumItem}>
                      <Text style={[styles.stakeNumValue, { color: "#34D399" }]}>{s.expectedProfit.toFixed(2)}</Text>
                      <Text style={[styles.stakeNumLabel, { color: colors.mutedForeground }]}>الربح المتوقع</Text>
                    </View>
                  </View>
                  <Text style={[styles.stakeDate, { color: colors.mutedForeground }]}>
                    {new Date(s.createdAt).toLocaleDateString("ar-SA")} — {new Date(s.endDate).toLocaleDateString("ar-SA")}
                  </Text>
                </View>
              ))
            )}
          </>
        )}

        {/* ───────────── SETTINGS ───────────── */}
        {section === "settings" && (
          <>
            <SettingsField
              label="سعر الذهب (تجاوز CoinGecko)"
              placeholder="اتركه فارغاً للسعر الحي"
              value={settingsForm.overrideGoldPrice != null ? String(settingsForm.overrideGoldPrice) : ""}
              onChangeText={(v) => setSettingsForm((p) => ({ ...p, overrideGoldPrice: v ? Number(v) : null }))}
              keyboardType="numeric"
              colors={colors}
            />
            <SettingsField
              label="الحد الأدنى للإيداع ($)"
              placeholder="50"
              value={settingsForm.minDeposit != null ? String(settingsForm.minDeposit) : ""}
              onChangeText={(v) => setSettingsForm((p) => ({ ...p, minDeposit: v ? Number(v) : undefined }))}
              keyboardType="numeric"
              colors={colors}
            />
            <SettingsField
              label="نسبة عمولة الإحالة (%)"
              placeholder="10"
              value={settingsForm.referralCommissionRate != null ? String(settingsForm.referralCommissionRate) : ""}
              onChangeText={(v) => setSettingsForm((p) => ({ ...p, referralCommissionRate: v ? Number(v) : 10 }))}
              keyboardType="numeric"
              colors={colors}
            />
            <SettingsField
              label="محفظة USDT"
              placeholder="عنوان المحفظة"
              value={settingsForm.usdtWallet ?? ""}
              onChangeText={(v) => setSettingsForm((p) => ({ ...p, usdtWallet: v }))}
              colors={colors}
            />
            <SettingsField
              label="محفظة BTC"
              placeholder="عنوان المحفظة"
              value={settingsForm.btcWallet ?? ""}
              onChangeText={(v) => setSettingsForm((p) => ({ ...p, btcWallet: v }))}
              colors={colors}
            />
            <SettingsField
              label="محفظة ETH"
              placeholder="عنوان المحفظة"
              value={settingsForm.ethWallet ?? ""}
              onChangeText={(v) => setSettingsForm((p) => ({ ...p, ethWallet: v }))}
              colors={colors}
            />
            <SettingsField
              label="واتساب الدعم"
              placeholder="+1234567890"
              value={settingsForm.supportWhatsapp ?? ""}
              onChangeText={(v) => setSettingsForm((p) => ({ ...p, supportWhatsapp: v }))}
              keyboardType="phone-pad"
              colors={colors}
            />
            <SettingsField
              label="تيليغرام الدعم"
              placeholder="@handle"
              value={settingsForm.supportTelegram ?? ""}
              onChangeText={(v) => setSettingsForm((p) => ({ ...p, supportTelegram: v }))}
              colors={colors}
            />
            <SettingsField
              label="توكن بوت تيليغرام"
              placeholder="Bot token"
              value={settingsForm.telegramBotToken ?? ""}
              onChangeText={(v) => setSettingsForm((p) => ({ ...p, telegramBotToken: v }))}
              colors={colors}
              secureTextEntry
            />
            <SettingsField
              label="معرف تيليغرام للإدارة"
              placeholder="Admin Telegram ID"
              value={settingsForm.adminTelegramId ?? ""}
              onChangeText={(v) => setSettingsForm((p) => ({ ...p, adminTelegramId: v }))}
              colors={colors}
            />
            {/* ── QR / Deposit Instruction Image Uploader ── */}
            <View style={styles.settingsField}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>
                صورة QR / تعليمات الإيداع
              </Text>
              {settingsForm.depositInstructionImage ? (
                <View style={{ alignItems: "center", gap: 10 }}>
                  <Image
                    source={{ uri: settingsForm.depositInstructionImage }}
                    style={{ width: "100%", height: 200, borderRadius: 8, resizeMode: "contain" }}
                  />
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TouchableOpacity
                      style={[styles.qrBtn, { backgroundColor: colors.gold }]}
                      onPress={handleUploadQR}
                      disabled={uploadingQR}
                    >
                      {uploadingQR
                        ? <ActivityIndicator size="small" color="#000" />
                        : <><Feather name="upload" size={14} color="#000" /><Text style={styles.qrBtnText}>تغيير الصورة</Text></>}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.qrBtn, { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }]}
                      onPress={() => setSettingsForm((p) => ({ ...p, depositInstructionImage: "" }))}
                    >
                      <Feather name="trash-2" size={14} color={colors.foreground} />
                      <Text style={[styles.qrBtnText, { color: colors.foreground }]}>حذف</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <TouchableOpacity
                  style={[styles.qrUploadBox, { borderColor: colors.border, backgroundColor: colors.card }]}
                  onPress={handleUploadQR}
                  disabled={uploadingQR}
                >
                  {uploadingQR ? (
                    <ActivityIndicator size="large" color={colors.gold} />
                  ) : (
                    <>
                      <Feather name="image" size={32} color={colors.mutedForeground} />
                      <Text style={{ color: colors.mutedForeground, marginTop: 8, textAlign: "center" }}>
                        اضغط لرفع صورة QR{"\n"}أو صورة تعليمات الإيداع
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: colors.gold }, savingSettings && { opacity: 0.6 }]}
              onPress={handleSaveSettings}
              disabled={savingSettings}
            >
              {savingSettings ? (
                <ActivityIndicator size="small" color="#000" />
              ) : (
                <>
                  <Feather name="save" size={16} color="#000" />
                  <Text style={styles.saveBtnText}>حفظ الإعدادات</Text>
                </>
              )}
            </TouchableOpacity>
          </>
        )}

        {/* ───────────── NOTIFICATIONS ───────────── */}
        {section === "notifications" && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>إرسال إشعار لمستخدم</Text>

            {/* User Selector */}
            <View style={[styles.notifCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>اختر المستخدم</Text>
              <ScrollView style={{ maxHeight: 180 }} nestedScrollEnabled>
                {users.map((u) => (
                  <TouchableOpacity
                    key={u.id}
                    onPress={() => setNotifUserId(u.id)}
                    style={[
                      styles.userSelectRow,
                      {
                        backgroundColor: notifUserId === u.id ? colors.gold + "22" : "transparent",
                        borderColor: notifUserId === u.id ? colors.gold : colors.border,
                      },
                    ]}
                  >
                    <View style={[styles.userAvatar, { backgroundColor: colors.gold + "22" }]}>
                      <Text style={[styles.userAvatarText, { color: colors.gold }]}>
                        {u.fullName?.[0] || "؟"}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.userName, { color: colors.foreground }]}>{u.fullName || "—"}</Text>
                      <Text style={[styles.userPhone, { color: colors.mutedForeground }]}>{u.phone}</Text>
                    </View>
                    {notifUserId === u.id && (
                      <Feather name="check-circle" size={18} color={colors.gold} />
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Notification Type */}
            <View style={{ gap: 8 }}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>نوع الإشعار</Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {(["info", "success", "warning", "error"] as const).map((t) => {
                  const typeColors: Record<string, string> = { info: "#818CF8", success: "#10B981", warning: "#F59E0B", error: "#EF4444" };
                  const typeLabels: Record<string, string> = { info: "معلومة", success: "نجاح", warning: "تحذير", error: "خطأ" };
                  return (
                    <TouchableOpacity
                      key={t}
                      onPress={() => setNotifType(t)}
                      style={[
                        styles.typeBtn,
                        {
                          backgroundColor: notifType === t ? typeColors[t] + "33" : colors.surface,
                          borderColor: notifType === t ? typeColors[t] : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.typeBtnText, { color: notifType === t ? typeColors[t] : colors.mutedForeground }]}>
                        {typeLabels[t]}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Title & Message */}
            <SettingsField
              label="عنوان الإشعار"
              placeholder="مثال: تم قبول إيداعك"
              value={notifTitle}
              onChangeText={setNotifTitle}
              colors={colors}
            />
            <View style={styles.settingsField}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>نص الرسالة</Text>
              <TextInput
                style={[
                  styles.fieldInput,
                  styles.messageInput,
                  { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card },
                ]}
                value={notifMessage}
                onChangeText={setNotifMessage}
                placeholder="اكتب نص الإشعار هنا..."
                placeholderTextColor={colors.mutedForeground}
                multiline
                numberOfLines={4}
                textAlign="right"
                textAlignVertical="top"
              />
            </View>

            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: colors.gold }, sendingNotif && { opacity: 0.6 }]}
              onPress={handleSendNotification}
              disabled={sendingNotif}
            >
              {sendingNotif ? (
                <ActivityIndicator size="small" color="#000" />
              ) : (
                <>
                  <Feather name="send" size={16} color="#000" />
                  <Text style={styles.saveBtnText}>إرسال الإشعار</Text>
                </>
              )}
            </TouchableOpacity>
          </>
        )}

        {/* ───────────── MESSAGES ───────────── */}
        {section === "messages" && (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
              <TouchableOpacity onPress={() => refetchMessages()}>
                <Feather name="refresh-cw" size={16} color={colors.mutedForeground} />
              </TouchableOpacity>
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                الرسائل المباشرة ({directMessages.filter((m) => !m.isRead).length} غير مقروء)
              </Text>
            </View>

            {loadingMessages ? (
              <ActivityIndicator color={colors.gold} size="large" style={{ marginTop: 20 }} />
            ) : directMessages.length === 0 ? (
              <View style={[styles.notifCard, { backgroundColor: colors.card, borderColor: colors.border, alignItems: "center", gap: 10 }]}>
                <Feather name="message-square" size={36} color={colors.mutedForeground} />
                <Text style={[styles.fieldLabel, { color: colors.mutedForeground, textAlign: "center" }]}>
                  لا توجد رسائل مباشرة بعد
                </Text>
              </View>
            ) : (
              directMessages.map((msg) => (
                <View
                  key={msg.id}
                  style={[
                    styles.notifCard,
                    {
                      backgroundColor: msg.isRead ? colors.card : colors.surface,
                      borderColor: msg.isRead ? colors.border : colors.gold,
                      borderWidth: msg.isRead ? 1 : 1.5,
                    },
                  ]}
                >
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                      {!msg.isRead && (
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.gold }} />
                      )}
                      <TouchableOpacity
                        onPress={() => !msg.isRead && handleMarkMessageRead(msg.id)}
                        disabled={msg.isRead || markingMsgId === msg.id}
                      >
                        {markingMsgId === msg.id ? (
                          <ActivityIndicator size="small" color={colors.gold} />
                        ) : !msg.isRead ? (
                          <Text style={{ fontSize: 11, color: colors.gold, fontFamily: "Inter_500Medium" }}>
                            تعيين مقروء
                          </Text>
                        ) : (
                          <Text style={{ fontSize: 11, color: colors.mutedForeground, fontFamily: "Inter_400Regular" }}>
                            مقروء ✓
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 2 }}>
                      <Text style={[styles.userName, { color: colors.foreground }]}>{msg.userFullName}</Text>
                      <Text style={[styles.userPhone, { color: colors.mutedForeground }]}>{msg.userPhone}</Text>
                    </View>
                  </View>
                  <Text style={[{ color: colors.foreground, fontFamily: "Inter_400Regular", fontSize: 14, lineHeight: 22, textAlign: "right" }]}>
                    {msg.message}
                  </Text>
                  <Text style={[styles.userPhone, { color: colors.mutedForeground, marginTop: 6, textAlign: "left" }]}>
                    {new Date(msg.createdAt).toLocaleDateString("ar", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}
                  </Text>
                </View>
              ))
            )}
          </>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* Edit User Balance Modal */}
      <Modal visible={editUser !== null} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              تعديل بيانات {editUser?.fullName}
            </Text>
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>الرصيد ($)</Text>
            <TextInput
              style={[styles.fieldInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
              value={editBalance}
              onChangeText={setEditBalance}
              keyboardType="numeric"
              placeholder="0.00"
              placeholderTextColor={colors.mutedForeground}
            />
            <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>إجمالي الأرباح ($)</Text>
            <TextInput
              style={[styles.fieldInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }]}
              value={editProfit}
              onChangeText={setEditProfit}
              keyboardType="numeric"
              placeholder="0.00"
              placeholderTextColor={colors.mutedForeground}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: "#EF4444" }]}
                onPress={() => setEditUser(null)}
              >
                <Text style={styles.modalBtnText}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.gold }, actionLoading === "editUser" && { opacity: 0.6 }]}
                onPress={handleEditUserSave}
                disabled={actionLoading === "editUser"}
              >
                {actionLoading === "editUser" ? (
                  <ActivityIndicator size="small" color="#000" />
                ) : (
                  <Text style={[styles.modalBtnText, { color: "#000" }]}>حفظ</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function TxCard({
  tx, colors, actionLoading, onAction,
}: {
  tx: AdminTransaction;
  colors: ReturnType<typeof useColors>;
  actionLoading: string | null;
  onAction: (id: string, action: "approve" | "reject") => void;
}) {
  return (
    <View style={[styles.txCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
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
      {tx.walletAddress ? <Text style={[styles.txMeta, { color: colors.mutedForeground }]}>المحفظة: {tx.walletAddress}</Text> : null}
      {tx.txHash && !tx.proofImageUrl ? <Text style={[styles.txMeta, { color: colors.mutedForeground }]}>Hash: {tx.txHash.slice(0, 24)}...</Text> : null}
      {tx.proofImageUrl ? (
        <View style={{ marginVertical: 8, gap: 4 }}>
          <Text style={[styles.txMeta, { color: colors.mutedForeground }]}>صورة إثبات التحويل:</Text>
          <TouchableOpacity
            onPress={() => { if (tx.proofImageUrl) { void Linking.openURL(tx.proofImageUrl); } }}
            activeOpacity={0.85}
          >
            <Image
              source={{ uri: tx.proofImageUrl }}
              style={{ width: "100%", height: 160, borderRadius: 10, backgroundColor: "#1C1C1C" }}
              resizeMode="cover"
            />
            <View style={{ position: "absolute", bottom: 8, right: 8, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}>
              <Text style={{ color: "#fff", fontSize: 11, fontFamily: "Inter_500Medium" }}>اضغط للعرض الكامل</Text>
            </View>
          </TouchableOpacity>
        </View>
      ) : null}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={[styles.actionBtn, styles.approveBtn]}
          onPress={() => onAction(tx.id, "approve")}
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
          onPress={() => onAction(tx.id, "reject")}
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
  );
}

function SettingsField({
  label, placeholder, value, onChangeText, keyboardType, colors, secureTextEntry,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (v: string) => void;
  keyboardType?: "default" | "numeric" | "phone-pad" | "email-address";
  colors: ReturnType<typeof useColors>;
  secureTextEntry?: boolean;
}) {
  return (
    <View style={styles.settingsField}>
      <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>{label}</Text>
      <TextInput
        style={[styles.fieldInput, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.card }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        keyboardType={keyboardType ?? "default"}
        secureTextEntry={secureTextEntry}
        textAlign="right"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  noAccessText: { fontSize: 16, fontFamily: "Inter_500Medium" },

  tabBar: { borderBottomWidth: 1, maxHeight: 60 },
  tabBarContent: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8 },
  tab: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 14 },
  tabLabel: { fontSize: 12, fontFamily: "Inter_500Medium" },

  pageHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 20, justifyContent: "flex-end" },
  pageTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },

  sectionTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginBottom: 12, textAlign: "right" },

  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 24 },
  statCard: {
    width: "30%", flex: 1, minWidth: "28%", padding: 14, borderRadius: 12, borderWidth: 1,
    alignItems: "center", gap: 6,
  },
  statValue: { fontSize: 20, fontFamily: "Inter_700Bold" },
  statLabel: { fontSize: 11, fontFamily: "Inter_400Regular", textAlign: "center" },

  emptyCard: { borderRadius: 12, borderWidth: 1, padding: 32, alignItems: "center", gap: 12, marginBottom: 24 },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },

  txCard: { borderRadius: 12, borderWidth: 1, padding: 16, marginBottom: 12, gap: 10 },
  txHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  txDetails: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  txType: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  txAmount: { fontSize: 18, fontFamily: "Inter_700Bold" },
  txDate: { fontSize: 12, fontFamily: "Inter_400Regular" },
  txMeta: { fontSize: 11, fontFamily: "Inter_400Regular" },
  txRow: { flexDirection: "row", alignItems: "center", padding: 14, borderRadius: 10, borderWidth: 1, marginBottom: 8, gap: 10 },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 4 },
  actionBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: 8 },
  approveBtn: { backgroundColor: "#10B981" },
  rejectBtn: { backgroundColor: "#EF4444" },
  actionBtnText: { color: "#fff", fontFamily: "Inter_600SemiBold", fontSize: 14 },

  userCard: { borderRadius: 12, borderWidth: 1, padding: 16, marginBottom: 12, gap: 12 },
  userHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  userAvatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  userAvatarText: { fontSize: 18, fontFamily: "Inter_700Bold" },
  userName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  userPhone: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  userStats: { flexDirection: "row", gap: 8 },
  userStatItem: { flex: 1, alignItems: "center", gap: 2 },
  userStatValue: { fontSize: 14, fontFamily: "Inter_700Bold" },
  userStatLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },
  editBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 10, borderRadius: 8, borderWidth: 1 },
  editBtnText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },

  filterRow: { flexDirection: "row", gap: 8, marginBottom: 16 },
  filterBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: "transparent", alignItems: "center" },
  filterBtnText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },

  stakeCard: { borderRadius: 12, borderWidth: 1, padding: 16, marginBottom: 12, gap: 10 },
  stakeHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  stakePlan: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  stakeUser: { fontSize: 13, fontFamily: "Inter_400Regular" },
  stakeNumbers: { flexDirection: "row", gap: 8 },
  stakeNumItem: { flex: 1, alignItems: "center", gap: 2 },
  stakeNumValue: { fontSize: 13, fontFamily: "Inter_700Bold" },
  stakeNumLabel: { fontSize: 10, fontFamily: "Inter_400Regular" },
  stakeDate: { fontSize: 11, fontFamily: "Inter_400Regular" },

  settingsField: { marginBottom: 16 },
  fieldLabel: { fontSize: 12, fontFamily: "Inter_500Medium", marginBottom: 6, textAlign: "right" },
  fieldInput: { borderWidth: 1, borderRadius: 8, padding: 12, fontSize: 14, fontFamily: "Inter_400Regular" },
  qrUploadBox: { borderWidth: 2, borderStyle: "dashed", borderRadius: 12, paddingVertical: 32, alignItems: "center", justifyContent: "center" },
  qrBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  qrBtnText: { fontSize: 13, fontFamily: "Inter_500Medium", color: "#000" },
  saveBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, borderRadius: 10, marginTop: 8 },
  saveBtnText: { fontSize: 15, fontFamily: "Inter_700Bold", color: "#000" },

  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },

  modalOverlay: { flex: 1, backgroundColor: "#00000099", alignItems: "center", justifyContent: "center" },
  modalBox: { width: "85%", borderRadius: 16, borderWidth: 1, padding: 24, gap: 12 },
  modalTitle: { fontSize: 17, fontFamily: "Inter_700Bold", textAlign: "right", marginBottom: 8 },
  modalActions: { flexDirection: "row", gap: 12, marginTop: 8 },
  modalBtn: { flex: 1, paddingVertical: 12, borderRadius: 8, alignItems: "center" },
  modalBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#fff" },

  notifCard: { borderRadius: 12, borderWidth: 1, padding: 12, marginBottom: 4 },
  userSelectRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    paddingVertical: 10, paddingHorizontal: 8,
    borderRadius: 8, borderWidth: 1, marginBottom: 6,
  },
  typeBtn: {
    flex: 1, paddingVertical: 8, borderRadius: 8, borderWidth: 1, alignItems: "center",
  },
  typeBtnText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  messageInput: { minHeight: 100, paddingTop: 12 },

  distributeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 14,
    borderWidth: 1.5,
    marginBottom: 20,
  },
  distributeBtnText: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
});
