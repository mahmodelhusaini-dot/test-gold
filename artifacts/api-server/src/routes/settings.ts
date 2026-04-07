import { Router } from "express";
import { supabase } from "../lib/supabase";

const router = Router();

const DEFAULT_SETTINGS = {
  usdtWallet: "TRX7NHqjeKQxGTCi8q8ZY4pL5GBXsciMPD",
  btcWallet: "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh",
  ethWallet: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
  goldWallet: "gold_wallet_address_placeholder",
  minDeposit: 50,
  termsAndConditions:
    "شروط وأحكام منصة Golden Stake\n\nبالتسجيل في هذه المنصة، أنت توافق على جميع الشروط والأحكام المذكورة. العوائد المذكورة تقديرية وغير مضمونة. قد تتضمن الاستثمارات في العملات المشفرة مخاطر عالية.",
  privacyPolicy:
    "سياسة الخصوصية لمنصة Golden Stake\n\nنحن نحترم خصوصيتك ونلتزم بحماية بياناتك الشخصية وفقاً للقوانين المعمول بها.",
  supportWhatsapp: "+1234567890",
  supportTelegram: "@goldenstake_support",
};

function requireAdminKey(req: Parameters<Router>[0], res: Parameters<Router>[1]): boolean {
  const adminKey = process.env.ADMIN_API_KEY;
  const provided = req.headers["x-admin-key"];
  if (!adminKey || provided !== adminKey) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  return true;
}

router.get("/settings", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("system_settings")
      .select("*")
      .limit(1)
      .single();

    if (error || !data) {
      return res.json(DEFAULT_SETTINGS);
    }

    return res.json({
      usdtWallet: data.usdt_wallet || DEFAULT_SETTINGS.usdtWallet,
      btcWallet: data.btc_wallet || DEFAULT_SETTINGS.btcWallet,
      ethWallet: data.eth_wallet || DEFAULT_SETTINGS.ethWallet,
      goldWallet: data.gold_wallet || DEFAULT_SETTINGS.goldWallet,
      minDeposit: data.min_deposit || DEFAULT_SETTINGS.minDeposit,
      termsAndConditions:
        data.terms_and_conditions || DEFAULT_SETTINGS.termsAndConditions,
      privacyPolicy: data.privacy_policy || DEFAULT_SETTINGS.privacyPolicy,
      supportWhatsapp:
        data.support_whatsapp || DEFAULT_SETTINGS.supportWhatsapp,
      supportTelegram:
        data.support_telegram || DEFAULT_SETTINGS.supportTelegram,
    });
  } catch (err) {
    req.log.error({ err }, "Get settings error");
    return res.json(DEFAULT_SETTINGS);
  }
});

router.put("/settings", async (req, res) => {
  if (!requireAdminKey(req, res)) return res;

  const {
    usdtWallet,
    btcWallet,
    ethWallet,
    goldWallet,
    minDeposit,
    telegramBotToken,
    adminTelegramId,
    termsAndConditions,
    privacyPolicy,
    supportWhatsapp,
    supportTelegram,
  } = req.body as {
    usdtWallet?: string;
    btcWallet?: string;
    ethWallet?: string;
    goldWallet?: string;
    minDeposit?: number;
    telegramBotToken?: string;
    adminTelegramId?: string;
    termsAndConditions?: string;
    privacyPolicy?: string;
    supportWhatsapp?: string;
    supportTelegram?: string;
  };

  try {
    const { data: existing } = await supabase
      .from("system_settings")
      .select("id")
      .limit(1)
      .single();

    const updatePayload: Record<string, unknown> = {};
    if (usdtWallet !== undefined) updatePayload.usdt_wallet = usdtWallet;
    if (btcWallet !== undefined) updatePayload.btc_wallet = btcWallet;
    if (ethWallet !== undefined) updatePayload.eth_wallet = ethWallet;
    if (goldWallet !== undefined) updatePayload.gold_wallet = goldWallet;
    if (minDeposit !== undefined) updatePayload.min_deposit = minDeposit;
    if (telegramBotToken !== undefined) updatePayload.telegram_bot_token = telegramBotToken;
    if (adminTelegramId !== undefined) updatePayload.admin_telegram_id = adminTelegramId;
    if (termsAndConditions !== undefined) updatePayload.terms_and_conditions = termsAndConditions;
    if (privacyPolicy !== undefined) updatePayload.privacy_policy = privacyPolicy;
    if (supportWhatsapp !== undefined) updatePayload.support_whatsapp = supportWhatsapp;
    if (supportTelegram !== undefined) updatePayload.support_telegram = supportTelegram;

    if (existing) {
      await supabase
        .from("system_settings")
        .update(updatePayload)
        .eq("id", existing.id);
    } else {
      await supabase.from("system_settings").insert(updatePayload);
    }

    return res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Update settings error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
