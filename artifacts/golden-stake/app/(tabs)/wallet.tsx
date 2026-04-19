import React, { useState, useEffect } from "react";
import {
  ActivityIndicator,
  Alert,
  Clipboard,
  Image,
  Linking,
  Modal,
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
import * as ImagePicker from "expo-image-picker";
import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system";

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
const MERCURYO_URL = "https://exchange.mercuryo.io/?currency=USDT&network=TRC20";

type DepositStep = "menu" | "card" | "manual";

export default function WalletScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { user, isLoading: authLoading, token } = useAuth();

  const [showDeposit, setShowDeposit] = useState(false);
  const [depositStep, setDepositStep] = useState<DepositStep>("menu");

  const [depositAmount, setDepositAmount] = useState("");
  const [proofImage, setProofImage] = useState<{ uri: string; base64?: string | null; mimeType?: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [mercuryoOpened, setMercuryoOpened] = useState(false);

  const [showWithdraw, setShowWithdraw] = useState(false);
  const [withdrawCurrency, setWithdrawCurrency] = useState("USDT");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawWallet, setWithdrawWallet] = useState("");

  useEffect(() => {
    if (!authLoading && !user) router.replace("/auth/login");
  }, [user, authLoading]);

  const { data: profile, refetch: refetchProfile } = useGetProfile({
    query: { enabled: !!user, queryKey: getGetProfileQueryKey() },
  });

  const { data: transactions, isLoading, refetch: refetchTx } = useGetTransactions({
    query: { enabled: !!user, queryKey: getGetTransactionsQueryKey() },
  });

  const { data: settings } = useGetSystemSettings({
    query: { enabled: !!user, queryKey: getGetSystemSettingsQueryKey() },
  });

  const { mutateAsync: createDeposit, isPending: depositing } = useCreateDeposit();
  const { mutateAsync: createWithdrawal, isPending: withdrawing } = useCreateWithdrawal();

  const apiBase = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;

  function refetch() {
    refetchProfile();
    refetchTx();
  }

  function closeDeposit() {
    setShowDeposit(false);
    setDepositStep("menu");
    setDepositAmount("");
    setProofImage(null);
    setUploading(false);
    setMercuryoOpened(false);
  }

  function copyAddress(address: string) {
    Clipboard.setString(address);
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    Alert.alert("تم النسخ", "تم نسخ عنوان المحفظة");
  }

  async function handlePickImage() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("إذن مطلوب", "يجب السماح بالوصول إلى معرض الصور");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: false,
      quality: 0.5,
      base64: true,
      exif: false,
    });
    if (!result.canceled && result.assets.length > 0) {
      const asset = result.assets[0];
      setProofImage({
        uri: asset.uri,
        base64: asset.base64,
        mimeType: asset.mimeType || "image/jpeg",
      });
    }
  }

  // ── Save QR image to device (full quality from original Supabase URL) ──────
  async function handleSaveQR(imageUrl: string) {
    if (Platform.OS === "web") {
      // Web: trigger browser download via hidden anchor
      const a = document.createElement("a");
      a.href = imageUrl;
      a.download = "qr-deposit.jpg";
      a.target = "_blank";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    // Native: request permission → download to temp file → save to media library
    const { status } = await MediaLibrary.requestPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("إذن مطلوب", "يجب السماح بالوصول إلى معرض الصور لحفظ الصورة");
      return;
    }
    try {
      const fileUri = `${FileSystem.cacheDirectory}qr-deposit.jpg`;
      const { uri } = await FileSystem.downloadAsync(imageUrl, fileUri);
      await MediaLibrary.saveToLibraryAsync(uri);
      Alert.alert("تم الحفظ ✓", "تم حفظ صورة QR في معرض الصور");
    } catch {
      Alert.alert("خطأ", "فشل حفظ الصورة");
    }
  }

  // Cross-platform alert — Alert.alert on web can fail after Modal close
  function xAlert(title: string, message: string) {
    if (Platform.OS === "web") {
      setTimeout(() => window.alert(`${title}\n\n${message}`), 80);
    } else {
      Alert.alert(title, message);
    }
  }

  async function handleManualDeposit() {
    if (!depositAmount) {
      xAlert("خطأ", "أدخل مبلغ الإيداع");
      return;
    }
    const amount = parseFloat(depositAmount);
    if (isNaN(amount) || amount <= 0) {
      xAlert("خطأ", "أدخل مبلغاً صحيحاً");
      return;
    }
    if (!proofImage) {
      xAlert("خطأ", "يجب إرفاق صورة إثبات التحويل");
      return;
    }

    try {
      setUploading(true);

      // ── Step 1: Get a signed upload URL from the API server ──────────────
      const signedRes = await fetch(`${apiBase}/api/upload/deposit-proof/signed-url`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!signedRes.ok) {
        const e = await signedRes.json().catch(() => ({})) as { error?: string };
        throw new Error(e.error || "فشل الحصول على رابط الرفع");
      }
      const { signedUrl, publicUrl } = await signedRes.json() as {
        signedUrl: string;
        publicUrl: string;
        path: string;
        token: string;
      };

      // ── Step 2: Upload image DIRECTLY to Supabase (no proxy) ─────────────
      // Fetch the image as a Blob from the local URI (works on both web & mobile)
      const imageBlob = await fetch(proofImage.uri).then((r) => r.blob());

      const uploadRes = await fetch(signedUrl, {
        method: "PUT",
        headers: { "Content-Type": "image/jpeg" },
        body: imageBlob,
      });

      if (!uploadRes.ok) {
        // Fallback: try old base64 path if direct upload fails
        if (proofImage.base64) {
          const fallbackRes = await fetch(`${apiBase}/api/upload/deposit-proof`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ imageBase64: proofImage.base64 }),
          });
          if (!fallbackRes.ok) {
            const fe = await fallbackRes.json().catch(() => ({})) as { error?: string };
            throw new Error(fe.error || "فشل رفع الصورة");
          }
          const fd = await fallbackRes.json() as { url: string };
          await createDeposit({ data: { amount, currency: "USDT", proofImageUrl: fd.url } });
          closeDeposit();
          refetch();
          xAlert("تم الإرسال ✓", "تم إرسال طلب الإيداع بنجاح وهو قيد المراجعة خلال 24 ساعة");
          return;
        }
        throw new Error("فشل رفع الصورة — حاول مرة أخرى");
      }

      // ── Step 3: Submit deposit with the public URL ───────────────────────
      await createDeposit({ data: { amount, currency: "USDT", proofImageUrl: publicUrl } });

      closeDeposit();
      refetch();
      xAlert("تم الإرسال ✓", "تم إرسال طلب الإيداع بنجاح وهو قيد المراجعة خلال 24 ساعة");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "فشل إرسال الطلب";
      xAlert("خطأ", msg);
    } finally {
      setUploading(false);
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
        data: { amount, currency: withdrawCurrency, walletAddress: withdrawWallet.trim() },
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

  const balance = profile?.balance ?? user?.balance ?? 0;
  const inStake = profile?.totalInvested ?? user?.totalInvested ?? 0;
  const totalNet = balance + inStake;
  const usdtAddress = settings?.usdtWallet || "";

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
          onPress={() => { setDepositStep("menu"); setShowDeposit(true); }}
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
        onRequestClose={closeDeposit}
        statusBarTranslucent
      >
        <View style={[styles.modalScreen, { backgroundColor: "#121212" }]}>
          {/* Header */}
          <View style={[styles.modalHeader, { borderBottomColor: "#2A2A2A", paddingTop: insets.top + 12 }]}>
            {depositStep !== "menu" ? (
              <TouchableOpacity onPress={() => setDepositStep("menu")} style={styles.closeBtn}>
                <Feather name="arrow-right" size={22} color="#fff" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity onPress={closeDeposit} style={styles.closeBtn}>
                <Feather name="x" size={22} color="#fff" />
              </TouchableOpacity>
            )}
            <Text style={[styles.modalTitle, { color: "#D4AF37" }]}>
              {depositStep === "menu" ? "إيداع USDT" : depositStep === "card" ? "شراء USDT" : "إيداع يدوي"}
            </Text>
            <View style={{ width: 40 }} />
          </View>

          {/* ── MENU STEP ── */}
          {depositStep === "menu" && (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={[styles.menuContent, { paddingBottom: insets.bottom + 32 }]}
              showsVerticalScrollIndicator={false}
            >
              {/* USDT badge */}
              <View style={styles.usdtBadge}>
                <View style={[styles.usdtIcon, { backgroundColor: "#26A17B22" }]}>
                  <Text style={styles.usdtEmoji}>₮</Text>
                </View>
                <Text style={styles.usdtTitle}>USDT TRC-20</Text>
                <Text style={styles.usdtSubtitle}>الإيداع متاح فقط عبر شبكة TRC-20</Text>
              </View>

              {/* Button 1 */}
              <TouchableOpacity
                style={[styles.methodCard, { backgroundColor: "#1C1C1C", borderColor: "#D4AF37" }]}
                onPress={() => setDepositStep("card")}
                activeOpacity={0.85}
              >
                <View style={[styles.methodIconCircle, { backgroundColor: "#D4AF3722" }]}>
                  <Text style={styles.methodEmoji}>💳</Text>
                </View>
                <View style={styles.methodText}>
                  <Text style={styles.methodTitle}>شراء USDT عبر البطاقة البنكية</Text>
                  <Text style={styles.methodSub}>ادفع بالبطاقة وتلقّ USDT مباشرةً</Text>
                </View>
                <Feather name="chevron-left" size={20} color="#D4AF37" />
              </TouchableOpacity>

              {/* Button 2 */}
              <TouchableOpacity
                style={[styles.methodCard, { backgroundColor: "#1C1C1C", borderColor: "#D4AF37" }]}
                onPress={() => setDepositStep("manual")}
                activeOpacity={0.85}
              >
                <View style={[styles.methodIconCircle, { backgroundColor: "#D4AF3722" }]}>
                  <Text style={styles.methodEmoji}>🔗</Text>
                </View>
                <View style={styles.methodText}>
                  <Text style={styles.methodTitle}>إيداع USDT من محفظة خارجية</Text>
                  <Text style={styles.methodSub}>أرسل USDT وارفع صورة إثبات التحويل</Text>
                </View>
                <Feather name="chevron-left" size={20} color="#D4AF37" />
              </TouchableOpacity>

              {/* Warning */}
              <View style={[styles.warningBox, { backgroundColor: "#EF444420", borderColor: "#EF4444" }]}>
                <Feather name="alert-triangle" size={16} color="#EF4444" />
                <Text style={[styles.warningText, { color: "#EF4444" }]}>
                  تحذير: تأكد دائماً من اختيار شبكة USDT TRC-20 فقط. إرسال عبر شبكة أخرى سيؤدي إلى ضياع الأموال.
                </Text>
              </View>
            </ScrollView>
          )}

          {/* ── CARD GATEWAY STEP ── */}
          {depositStep === "card" && (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={[styles.modalContent, { paddingBottom: insets.bottom + 32 }]}
              showsVerticalScrollIndicator={false}
            >
              {/* USDT Address */}
              <View style={[styles.addressBox, { backgroundColor: "#1C1C1C", borderColor: "#D4AF37" }]}>
                <Text style={[styles.addressLabel, { color: "#888" }]}>
                  عنوان الإيداع — USDT TRC-20
                </Text>
                <Text style={[styles.addressValue, { color: "#fff" }]} selectable>
                  {usdtAddress || "جاري التحميل..."}
                </Text>
                <TouchableOpacity
                  style={[styles.copyBtn, { backgroundColor: "#D4AF3720" }]}
                  onPress={() => copyAddress(usdtAddress)}
                >
                  <Feather name="copy" size={15} color="#D4AF37" />
                  <Text style={[styles.copyText, { color: "#D4AF37" }]}>نسخ العنوان</Text>
                </TouchableOpacity>
              </View>

              {/* TRC-20 critical warning */}
              <View style={[styles.trc20Warning, { backgroundColor: "#EF444420", borderColor: "#EF4444" }]}>
                <Feather name="alert-octagon" size={20} color="#EF4444" />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.trc20WarningTitle, { color: "#EF4444" }]}>
                    ⚠️ يجب اختيار شبكة USDT TRC-20
                  </Text>
                  <Text style={[styles.trc20WarningText, { color: "#EF444499" }]}>
                    لا تستخدم ERC-20 أو BEP-20. أي إرسال عبر شبكة أخرى سيؤدي إلى فقدان الأموال.
                  </Text>
                </View>
              </View>

              {/* Steps */}
              <View style={[styles.stepsBox, { backgroundColor: "#1C1C1C", borderColor: "#2A2A2A" }]}>
                <Text style={[styles.stepsTitle, { color: "#D4AF37" }]}>كيفية الشراء:</Text>
                {[
                  "انسخ عنوان المحفظة أعلاه",
                  'اضغط "فتح بوابة الدفع" أدناه',
                  "أدخل المبلغ واختر TRC-20",
                  "أكمل الدفع ببطاقتك البنكية",
                  "سيُضاف USDT لمحفظتنا تلقائياً",
                ].map((step, i) => (
                  <View key={i} style={styles.stepRow}>
                    <View style={[styles.stepNum, { backgroundColor: "#D4AF3730" }]}>
                      <Text style={[styles.stepNumText, { color: "#D4AF37" }]}>{i + 1}</Text>
                    </View>
                    <Text style={[styles.stepText, { color: "#ccc" }]}>{step}</Text>
                  </View>
                ))}
              </View>

              {!mercuryoOpened ? (
                <>
                  <GoldButton
                    title="فتح بوابة الدفع 💳"
                    onPress={() => {
                      Linking.openURL(MERCURYO_URL);
                      setMercuryoOpened(true);
                    }}
                  />
                  <TouchableOpacity
                    style={[styles.skipBtn, { borderColor: "#2A2A2A" }]}
                    onPress={() => setDepositStep("manual")}
                  >
                    <Text style={[styles.skipBtnText, { color: "#888" }]}>
                      لديّ USDT بالفعل؟ إيداع من محفظة خارجية
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                <View style={[styles.successStep, { backgroundColor: "#1C1C1C", borderColor: "#D4AF37" }]}>
                  <Text style={{ fontSize: 40 }}>✅</Text>
                  <Text style={[styles.successTitle, { color: "#D4AF37" }]}>
                    تم فتح بوابة الدفع
                  </Text>
                  <Text style={[styles.successSub, { color: "#888" }]}>
                    بعد اكتمال الشراء وحصولك على USDT، ارجع إلى التطبيق وأرسل إيداعاً يدوياً مع صورة الإثبات
                  </Text>
                  <GoldButton
                    title="إيداع يدوي بعد الشراء 🔗"
                    onPress={() => { setMercuryoOpened(false); setDepositStep("manual"); }}
                  />
                  <TouchableOpacity
                    style={[styles.skipBtn, { borderColor: "#2A2A2A" }]}
                    onPress={() => { setMercuryoOpened(false); Linking.openURL(MERCURYO_URL); }}
                  >
                    <Text style={[styles.skipBtnText, { color: "#888" }]}>إعادة فتح البوابة</Text>
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>
          )}

          {/* ── MANUAL DEPOSIT STEP ── */}
          {depositStep === "manual" && (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={[styles.modalContent, { paddingBottom: insets.bottom + 32 }]}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Instruction Image */}
              {settings?.depositInstructionImage ? (
                <View>
                  <Image
                    source={{ uri: settings.depositInstructionImage }}
                    style={styles.instructionImage}
                    resizeMode="contain"
                  />
                  <TouchableOpacity
                    style={styles.saveQrBtn}
                    onPress={() => handleSaveQR(settings.depositInstructionImage!)}
                  >
                    <Feather name="download" size={14} color="#D4AF37" />
                    <Text style={styles.saveQrText}>حفظ صورة QR</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={[styles.instructionPlaceholder, { backgroundColor: "#1C1C1C", borderColor: "#2A2A2A" }]}>
                  <Feather name="image" size={32} color="#444" />
                  <Text style={{ color: "#444", fontSize: 12, fontFamily: "Inter_400Regular" }}>
                    صورة التعليمات (يضبطها المدير)
                  </Text>
                </View>
              )}

              {/* USDT Address */}
              <View style={[styles.addressBox, { backgroundColor: "#1C1C1C", borderColor: "#D4AF37" }]}>
                <Text style={[styles.addressLabel, { color: "#888" }]}>
                  عنوان الإيداع — USDT TRC-20
                </Text>
                <Text style={[styles.addressValue, { color: "#fff" }]} selectable>
                  {usdtAddress || "جاري التحميل..."}
                </Text>
                <TouchableOpacity
                  style={[styles.copyBtn, { backgroundColor: "#D4AF3720" }]}
                  onPress={() => copyAddress(usdtAddress)}
                >
                  <Feather name="copy" size={15} color="#D4AF37" />
                  <Text style={[styles.copyText, { color: "#D4AF37" }]}>نسخ العنوان</Text>
                </TouchableOpacity>
              </View>

              {/* TRC-20 warning */}
              <View style={[styles.warningBox, { backgroundColor: "#EF444420", borderColor: "#EF4444" }]}>
                <Feather name="alert-triangle" size={16} color="#EF4444" />
                <Text style={[styles.warningText, { color: "#EF4444" }]}>
                  يجب اختيار شبكة USDT TRC-20 فقط
                </Text>
              </View>

              {/* Amount Input */}
              <GoldInput
                label="المبلغ المُرسَل (USD)"
                placeholder="أدخل المبلغ"
                value={depositAmount}
                onChangeText={setDepositAmount}
                keyboardType="numeric"
              />

              {/* Image Picker */}
              <View style={styles.pickerSection}>
                <Text style={[styles.pickerLabel, { color: "#888" }]}>
                  ارفق صورة إثبات التحويل (Screenshot) *
                </Text>
                <TouchableOpacity
                  style={[styles.pickerBtn, { backgroundColor: "#1C1C1C", borderColor: proofImage ? "#D4AF37" : "#333" }]}
                  onPress={handlePickImage}
                  activeOpacity={0.8}
                >
                  {proofImage ? (
                    <Image source={{ uri: proofImage.uri }} style={styles.proofPreview} resizeMode="cover" />
                  ) : (
                    <>
                      <Feather name="upload" size={24} color="#D4AF37" />
                      <Text style={[styles.pickerBtnText, { color: "#888" }]}>اضغط لاختيار صورة من المعرض</Text>
                    </>
                  )}
                </TouchableOpacity>
                {proofImage && (
                  <TouchableOpacity onPress={() => setProofImage(null)} style={styles.removeImageBtn}>
                    <Feather name="x-circle" size={16} color="#EF4444" />
                    <Text style={{ color: "#EF4444", fontSize: 12, fontFamily: "Inter_500Medium" }}>
                      إزالة الصورة
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Note */}
              <View style={[styles.noteBox, { backgroundColor: "#D4AF3712", borderColor: "#D4AF37" }]}>
                <Feather name="info" size={15} color="#D4AF37" />
                <Text style={[styles.noteText, { color: "#D4AF3799" }]}>
                  أرسل USDT إلى العنوان أعلاه وارفع صورة تأكيد التحويل. سيُراجع طلبك خلال 24 ساعة.
                </Text>
              </View>

              <GoldButton
                title={uploading ? "جاري الرفع..." : "إرسال طلب الإيداع"}
                onPress={handleManualDeposit}
                loading={uploading || depositing}
              />
            </ScrollView>
          )}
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
          <View style={[styles.modalHeader, { borderBottomColor: colors.border, paddingTop: insets.top + 12 }]}>
            <TouchableOpacity onPress={() => setShowWithdraw(false)} style={styles.closeBtn}>
              <Feather name="x" size={22} color={colors.foreground} />
            </TouchableOpacity>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>سحب</Text>
            <View style={{ width: 40 }} />
          </View>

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

  balanceCard: { margin: 16, marginBottom: 0, borderRadius: 16, borderWidth: 1.5, padding: 20, gap: 14 },
  balanceMain: { alignItems: "center", gap: 4 },
  balanceTotalValue: { fontSize: 32, fontFamily: "Inter_700Bold", letterSpacing: 0.5 },
  balanceTotalLabel: { fontSize: 13, fontFamily: "Inter_400Regular" },
  balanceDivider: { height: 1 },
  balanceRow: { flexDirection: "row", justifyContent: "space-around", alignItems: "center" },
  balanceItem: { alignItems: "center", gap: 4, flex: 1 },
  balanceItemValue: { fontSize: 18, fontFamily: "Inter_700Bold" },
  balanceItemLabel: { fontSize: 12, fontFamily: "Inter_400Regular" },
  balanceVDivider: { width: 1, height: 36 },

  actionRow: { flexDirection: "row", marginHorizontal: 16, marginTop: 16, gap: 12 },
  actionBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, borderRadius: 14 },
  actionBtnText: { fontSize: 15, fontFamily: "Inter_700Bold", color: "#121212" },

  historyTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", marginHorizontal: 16, marginTop: 20, marginBottom: 4, textAlign: "right" },
  content: { padding: 16, gap: 12 },
  emptyState: { borderRadius: 16, borderWidth: 1, padding: 40, alignItems: "center", gap: 12, marginTop: 8 },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  txList: { gap: 10 },
  txItem: { flexDirection: "row", alignItems: "center", borderRadius: 12, borderWidth: 1, padding: 14, gap: 12 },
  txIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  txMiddle: { flex: 1, alignItems: "flex-end" },
  txType: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  txDate: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  txRight: { alignItems: "flex-start", gap: 4 },
  txAmount: { fontSize: 15, fontFamily: "Inter_700Bold" },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },

  modalScreen: { flex: 1 },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 14, borderBottomWidth: 1 },
  closeBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold", textAlign: "center" },
  modalContent: { padding: 20, gap: 16 },

  menuContent: { padding: 24, gap: 20 },
  usdtBadge: { alignItems: "center", gap: 10, paddingVertical: 24 },
  usdtIcon: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
  usdtEmoji: { fontSize: 36, color: "#26A17B" },
  usdtTitle: { fontSize: 22, fontFamily: "Inter_700Bold", color: "#D4AF37" },
  usdtSubtitle: { fontSize: 13, fontFamily: "Inter_400Regular", color: "#666", textAlign: "center" },

  methodCard: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 16, borderWidth: 1.5, padding: 18 },
  methodIconCircle: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  methodEmoji: { fontSize: 26 },
  methodText: { flex: 1, gap: 4 },
  methodTitle: { fontSize: 15, fontFamily: "Inter_700Bold", color: "#fff", textAlign: "right" },
  methodSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: "#666", textAlign: "right" },

  warningBox: { flexDirection: "row", gap: 10, borderRadius: 12, borderWidth: 1, padding: 14, alignItems: "flex-start" },
  warningText: { flex: 1, fontSize: 13, fontFamily: "Inter_500Medium", textAlign: "right", lineHeight: 20 },

  addressBox: { borderRadius: 14, borderWidth: 1.5, padding: 16, gap: 10 },
  addressLabel: { fontSize: 12, fontFamily: "Inter_500Medium", textAlign: "right" },
  addressValue: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "right", lineHeight: 20 },
  copyBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 14 },
  copyText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },

  trc20Warning: { flexDirection: "row", gap: 12, borderRadius: 14, borderWidth: 1.5, padding: 16, alignItems: "flex-start" },
  trc20WarningTitle: { fontSize: 14, fontFamily: "Inter_700Bold" },
  trc20WarningText: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 18 },

  stepsBox: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 12 },
  stepsTitle: { fontSize: 14, fontFamily: "Inter_700Bold", textAlign: "right", marginBottom: 4 },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  stepNum: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  stepNumText: { fontSize: 13, fontFamily: "Inter_700Bold" },
  stepText: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "right" },

  skipBtn: { borderRadius: 10, borderWidth: 1, paddingVertical: 12, alignItems: "center" },
  skipBtnText: { fontSize: 13, fontFamily: "Inter_400Regular" },
  successStep: { borderRadius: 20, borderWidth: 1.5, padding: 28, alignItems: "center", gap: 14 },
  successTitle: { fontSize: 20, fontFamily: "Inter_700Bold", textAlign: "center" },
  successSub: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 22 },

  instructionImage: { width: "100%", height: 200, borderRadius: 14 },
  instructionPlaceholder: { width: "100%", height: 160, borderRadius: 14, borderWidth: 1, borderStyle: "dashed", alignItems: "center", justifyContent: "center", gap: 8 },
  saveQrBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 8, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: "#D4AF3740", backgroundColor: "#D4AF3710" },
  saveQrText: { fontSize: 13, fontFamily: "Inter_500Medium", color: "#D4AF37" },

  pickerSection: { gap: 8 },
  pickerLabel: { fontSize: 13, fontFamily: "Inter_500Medium", textAlign: "right" },
  pickerBtn: { borderRadius: 14, borderWidth: 1.5, borderStyle: "dashed", padding: 24, alignItems: "center", gap: 10, minHeight: 120, justifyContent: "center" },
  pickerBtnText: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },
  proofPreview: { width: "100%", height: 200, borderRadius: 10 },
  removeImageBtn: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-end" },

  noteBox: { flexDirection: "row", gap: 10, borderRadius: 12, borderWidth: 1, padding: 14, alignItems: "flex-start" },
  noteText: { flex: 1, fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "right", lineHeight: 20 },

  formLabel: { fontSize: 14, fontFamily: "Inter_600SemiBold", textAlign: "right" },
  currencyRow: { gap: 8, flexDirection: "row", paddingBottom: 4 },
  currencyBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  currencyText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  useAllBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 10, borderWidth: 1, paddingVertical: 10 },
  useAllText: { fontSize: 13, fontFamily: "Inter_400Regular" },

  walletBox: { borderRadius: 14, borderWidth: 1.5, padding: 16, gap: 10 },
  walletLabel: { fontSize: 12, fontFamily: "Inter_500Medium", textAlign: "right" },
  walletAddress: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "right", lineHeight: 20 },
});
