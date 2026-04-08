import { Router } from "express";
import { supabase } from "../lib/supabase";
import { requireAuth } from "./profile";

const router = Router();

async function requireAdmin(authHeader: string | undefined): Promise<string | null> {
  const userId = await requireAuth(authHeader);
  if (!userId) return null;
  const { data } = await supabase.from("profiles").select("is_admin").eq("id", userId).single();
  return data?.is_admin === true ? userId : null;
}

router.get("/admin/users", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id,full_name,phone,balance,total_invested,total_profit,is_admin,referral_code,profit_bonus,created_at")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) return res.status(500).json({ error: "Failed to fetch users" });

    return res.json(
      (data || []).map((u) => ({
        id: u.id,
        fullName: u.full_name,
        phone: u.phone,
        balance: u.balance || 0,
        totalInvested: u.total_invested || 0,
        totalProfit: u.total_profit || 0,
        isAdmin: u.is_admin === true,
        referralCode: u.referral_code,
        profitBonus: u.profit_bonus || 0,
        createdAt: u.created_at,
      })),
    );
  } catch (err) {
    req.log.error({ err }, "Admin get users error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/admin/users/:id", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  const { id } = req.params;
  const { balance, totalProfit, profitBonus, isAdmin } = req.body as {
    balance?: number;
    totalProfit?: number;
    profitBonus?: number;
    isAdmin?: boolean;
  };

  const patch: Record<string, unknown> = {};
  if (balance !== undefined) patch.balance = balance;
  if (totalProfit !== undefined) patch.total_profit = totalProfit;
  if (profitBonus !== undefined) patch.profit_bonus = profitBonus;
  if (isAdmin !== undefined) patch.is_admin = isAdmin;

  if (Object.keys(patch).length === 0) {
    return res.status(400).json({ error: "Nothing to update" });
  }

  try {
    const { error } = await supabase.from("profiles").update(patch).eq("id", id);
    if (error) return res.status(500).json({ error: "Failed to update user" });
    return res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Admin patch user error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/admin/stakes", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  try {
    const { data, error } = await supabase
      .from("transactions")
      .select("*, profiles(full_name,phone), staking_plans(name,apy_rate,duration_days)")
      .eq("type", "stake")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) return res.status(500).json({ error: "Failed to fetch stakes" });

    return res.json(
      (data || []).map((t) => {
        const plan = t.staking_plans as { name: string; apy_rate: number; duration_days: number } | null;
        const profile = t.profiles as { full_name: string; phone: string } | null;
        const durationDays = plan?.duration_days ?? (t.metadata?.duration_days as number) ?? 30;
        const apyRate = plan?.apy_rate ?? (t.metadata?.apy_rate as number) ?? 0;
        const startDate = new Date(t.created_at);
        const endDate = new Date(startDate);
        endDate.setDate(endDate.getDate() + durationDays);
        const expectedProfit = (t.amount * apyRate * durationDays) / (365 * 100);
        return {
          id: t.id,
          userId: t.user_id,
          userName: profile?.full_name || "مستخدم",
          userPhone: profile?.phone || "",
          planName: plan?.name || (t.metadata?.plan_name as string) || "—",
          amount: t.amount,
          currency: t.currency || "USDT",
          expectedProfit,
          apyRate,
          durationDays,
          status: t.status,
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString(),
          createdAt: t.created_at,
        };
      }),
    );
  } catch (err) {
    req.log.error({ err }, "Admin get stakes error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/admin/settings-full", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  try {
    const [{ data: settings }, { data: secrets }] = await Promise.all([
      supabase.from("system_settings").select("*").limit(1).single(),
      supabase.from("admin_secrets").select("telegram_bot_token,admin_telegram_id").limit(1).single(),
    ]);

    return res.json({
      usdtWallet: settings?.usdt_wallet || "",
      btcWallet: settings?.btc_wallet || "",
      ethWallet: settings?.eth_wallet || "",
      goldWallet: settings?.gold_wallet || "",
      minDeposit: settings?.min_deposit || 50,
      overrideGoldPrice: settings?.override_gold_price ?? null,
      supportWhatsapp: settings?.support_whatsapp || "",
      supportTelegram: settings?.support_telegram || "",
      telegramBotToken: secrets?.telegram_bot_token || "",
      adminTelegramId: secrets?.admin_telegram_id || "",
    });
  } catch (err) {
    req.log.error({ err }, "Admin get settings error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/admin/settings", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  const {
    overrideGoldPrice,
    minDeposit,
    usdtWallet,
    btcWallet,
    ethWallet,
    goldWallet,
    supportWhatsapp,
    supportTelegram,
    telegramBotToken,
    adminTelegramId,
  } = req.body as Record<string, unknown>;

  try {
    const publicPayload: Record<string, unknown> = {};
    if (overrideGoldPrice !== undefined) publicPayload.override_gold_price = overrideGoldPrice;
    if (minDeposit !== undefined) publicPayload.min_deposit = minDeposit;
    if (usdtWallet !== undefined) publicPayload.usdt_wallet = usdtWallet;
    if (btcWallet !== undefined) publicPayload.btc_wallet = btcWallet;
    if (ethWallet !== undefined) publicPayload.eth_wallet = ethWallet;
    if (goldWallet !== undefined) publicPayload.gold_wallet = goldWallet;
    if (supportWhatsapp !== undefined) publicPayload.support_whatsapp = supportWhatsapp;
    if (supportTelegram !== undefined) publicPayload.support_telegram = supportTelegram;

    if (Object.keys(publicPayload).length > 0) {
      const { data: existing } = await supabase.from("system_settings").select("id").limit(1).single();
      if (existing) {
        await supabase.from("system_settings").update(publicPayload).eq("id", existing.id);
      } else {
        await supabase.from("system_settings").insert(publicPayload);
      }
    }

    const secretPayload: Record<string, unknown> = {};
    if (telegramBotToken !== undefined) secretPayload.telegram_bot_token = telegramBotToken;
    if (adminTelegramId !== undefined) secretPayload.admin_telegram_id = adminTelegramId;

    if (Object.keys(secretPayload).length > 0) {
      const { data: existing } = await supabase.from("admin_secrets").select("id").limit(1).single();
      if (existing) {
        await supabase.from("admin_secrets").update(secretPayload).eq("id", existing.id);
      } else {
        await supabase.from("admin_secrets").insert(secretPayload);
      }
    }

    return res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Admin patch settings error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
