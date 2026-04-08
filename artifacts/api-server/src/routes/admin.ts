import { Router } from "express";
import { supabase } from "../lib/supabase";
import { requireAuth } from "./profile";
import { distributeMaturedProfits } from "../lib/profitDistributor";

const router = Router();

async function requireAdmin(authHeader: string | undefined): Promise<string | null> {
  const userId = await requireAuth(authHeader);
  if (!userId) return null;
  const { data } = await supabase.from("profiles").select("is_admin").eq("id", userId).single();
  return data?.is_admin === true ? userId : null;
}

// ── Users ────────────────────────────────────────────────────────────────────
router.get("/admin/users", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  try {
    // Use * so missing optional columns don't crash the query
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      req.log.error({ err: error }, "Admin get users Supabase error");
      return res.status(500).json({ error: error.message });
    }

    return res.json(
      (data || []).map((u: Record<string, unknown>) => ({
        id: u.id,
        fullName: (u.full_name as string) || "",
        phone: (u.phone as string) || "",
        balance: Number(u.balance) || 0,
        totalInvested: Number(u.total_invested) || 0,
        totalProfit: Number(u.total_profit) || 0,
        isAdmin: u.is_admin === true,
        referralCode: (u.referral_code as string) || "",
        profitBonus: Number(u.profit_bonus) || 0,
        createdAt: u.created_at as string,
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

  // Always update balance (column guaranteed to exist after migration)
  const safePatch: Record<string, unknown> = {};
  if (balance !== undefined) safePatch.balance = balance;
  if (isAdmin !== undefined) safePatch.is_admin = isAdmin;

  // Optional columns — update separately so a missing column doesn't block balance update
  const extendedPatch: Record<string, unknown> = {};
  if (totalProfit !== undefined) extendedPatch.total_profit = totalProfit;
  if (profitBonus !== undefined) extendedPatch.profit_bonus = profitBonus;

  if (Object.keys(safePatch).length === 0 && Object.keys(extendedPatch).length === 0) {
    return res.status(400).json({ error: "Nothing to update" });
  }

  try {
    if (Object.keys(safePatch).length > 0) {
      const { error } = await supabase.from("profiles").update(safePatch).eq("id", id);
      if (error) return res.status(500).json({ error: error.message });
    }

    if (Object.keys(extendedPatch).length > 0) {
      const { error } = await supabase.from("profiles").update(extendedPatch).eq("id", id);
      if (error) req.log.warn({ err: error }, "Extended user patch failed (columns may be missing)");
    }

    return res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Admin patch user error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Stakes ───────────────────────────────────────────────────────────────────
router.get("/admin/stakes", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  try {
    // Avoid staking_plans join (no FK) — use metadata stored on the transaction instead.
    // Join profiles only (FK exists via user_id → profiles.id).
    const { data, error } = await supabase
      .from("transactions")
      .select("*, profiles(full_name,phone)")
      .eq("type", "stake")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      req.log.error({ err: error }, "Admin get stakes Supabase error");
      return res.status(500).json({ error: error.message });
    }

    return res.json(
      (data || []).map((t: Record<string, unknown>) => {
        const meta = (t.metadata as Record<string, unknown>) || {};
        const profile = t.profiles as { full_name?: string; phone?: string } | null;
        const durationDays = Number(meta.duration_days) || 30;
        const apyRate = Number(meta.apy_rate) || 0;
        const startDate = new Date(t.created_at as string);
        const endDate = new Date(startDate);
        endDate.setDate(endDate.getDate() + durationDays);
        const amount = Number(t.amount) || 0;
        const expectedProfit = (amount * apyRate * durationDays) / (365 * 100);
        return {
          id: t.id,
          userId: t.user_id,
          userName: profile?.full_name || "مستخدم",
          userPhone: profile?.phone || "",
          planName: (meta.plan_name as string) || "—",
          amount,
          currency: (t.currency as string) || "USDT",
          expectedProfit,
          apyRate,
          durationDays,
          status: t.status,
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString(),
          createdAt: t.created_at as string,
        };
      }),
    );
  } catch (err) {
    req.log.error({ err }, "Admin get stakes error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Settings ─────────────────────────────────────────────────────────────────
router.get("/admin/settings-full", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  try {
    const [{ data: settings }, { data: secrets }] = await Promise.all([
      supabase.from("system_settings").select("*").limit(1).single(),
      supabase.from("admin_secrets").select("telegram_bot_token,admin_telegram_id").limit(1).single(),
    ]);

    return res.json({
      usdtWallet: (settings as Record<string, unknown>)?.usdt_wallet || "",
      btcWallet: (settings as Record<string, unknown>)?.btc_wallet || "",
      ethWallet: (settings as Record<string, unknown>)?.eth_wallet || "",
      goldWallet: (settings as Record<string, unknown>)?.gold_wallet || "",
      minDeposit: Number((settings as Record<string, unknown>)?.min_deposit) || 50,
      overrideGoldPrice: (settings as Record<string, unknown>)?.override_gold_price ?? null,
      supportWhatsapp: (settings as Record<string, unknown>)?.support_whatsapp || "",
      supportTelegram: (settings as Record<string, unknown>)?.support_telegram || "",
      telegramBotToken: (secrets as Record<string, unknown>)?.telegram_bot_token || "",
      adminTelegramId: (secrets as Record<string, unknown>)?.admin_telegram_id || "",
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
    // ── Core settings (columns guaranteed to exist) ──
    const corePayload: Record<string, unknown> = {};
    if (minDeposit !== undefined) corePayload.min_deposit = Number(minDeposit);
    if (usdtWallet !== undefined) corePayload.usdt_wallet = usdtWallet;
    if (btcWallet !== undefined) corePayload.btc_wallet = btcWallet;
    if (ethWallet !== undefined) corePayload.eth_wallet = ethWallet;
    if (goldWallet !== undefined) corePayload.gold_wallet = goldWallet;
    if (supportWhatsapp !== undefined) corePayload.support_whatsapp = supportWhatsapp;
    if (supportTelegram !== undefined) corePayload.support_telegram = supportTelegram;

    if (Object.keys(corePayload).length > 0) {
      const { data: existing } = await supabase.from("system_settings").select("id").limit(1).single();
      let updateError: { message?: string } | null = null;

      if (existing) {
        const { error } = await supabase.from("system_settings").update(corePayload).eq("id", (existing as Record<string, unknown>).id as string);
        updateError = error;
      } else {
        const { error } = await supabase.from("system_settings").insert(corePayload);
        updateError = error;
      }

      if (updateError) {
        req.log.error({ err: updateError }, "Settings core update failed");
        return res.status(500).json({ error: updateError.message || "Failed to save settings" });
      }
    }

    // ── Optional: override_gold_price (column may not exist yet) ──
    if (overrideGoldPrice !== undefined) {
      const { data: existing } = await supabase.from("system_settings").select("id").limit(1).single();
      if (existing) {
        const { error } = await supabase
          .from("system_settings")
          .update({ override_gold_price: overrideGoldPrice === null ? null : Number(overrideGoldPrice) })
          .eq("id", (existing as Record<string, unknown>).id as string);
        if (error) {
          req.log.warn({ err: error }, "override_gold_price save failed — column may not exist. Run supabase-fix-profiles.sql");
        }
      }
    }

    // ── Telegram secrets ──
    const secretPayload: Record<string, unknown> = {};
    if (telegramBotToken !== undefined) secretPayload.telegram_bot_token = telegramBotToken;
    if (adminTelegramId !== undefined) secretPayload.admin_telegram_id = adminTelegramId;

    if (Object.keys(secretPayload).length > 0) {
      const { data: existing } = await supabase.from("admin_secrets").select("id").limit(1).single();
      if (existing) {
        await supabase.from("admin_secrets").update(secretPayload).eq("id", (existing as Record<string, unknown>).id as string);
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

// ── Notifications ─────────────────────────────────────────────────────────────
router.post("/admin/notifications", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  const { userId, title, message, type = "info" } = req.body as {
    userId: string;
    title: string;
    message: string;
    type?: string;
  };

  if (!userId || !title || !message) {
    return res.status(400).json({ error: "userId, title, and message are required" });
  }

  try {
    const { error } = await supabase.from("notifications").insert({
      user_id: userId,
      title,
      message,
      type,
      is_read: false,
    });

    if (error) {
      req.log.error({ err: error }, "Admin send notification error");
      return res.status(500).json({ error: error.message });
    }

    return res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Admin send notification error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Manual Profit Distribution ────────────────────────────────────────────────
router.post("/admin/distribute-profits", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  try {
    const result = await distributeMaturedProfits();
    return res.json({
      success: true,
      processed: result.processed,
      errors: result.errors,
      details: result.details,
    });
  } catch (err) {
    req.log.error({ err }, "Admin distribute profits error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Approve a pending stake ──────────────────────────────────────────────────
router.post("/admin/stakes/:id/approve", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  const { id } = req.params;

  try {
    const { data: stake, error: fetchErr } = await supabase
      .from("transactions")
      .select("*")
      .eq("id", id)
      .eq("type", "stake")
      .eq("status", "pending")
      .single();

    if (fetchErr || !stake) {
      return res.status(404).json({ error: "Pending stake not found" });
    }

    const { error: updateErr } = await supabase
      .from("transactions")
      .update({ status: "approved" })
      .eq("id", id)
      .eq("status", "pending");

    if (updateErr) {
      return res.status(500).json({ error: "Failed to approve stake" });
    }

    return res.json({ success: true, id });
  } catch (err) {
    req.log.error({ err }, "Admin approve stake error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
