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
      .select("usdt_wallet,btc_wallet,eth_wallet,gold_wallet,min_deposit,terms_and_conditions,privacy_policy,support_whatsapp,support_telegram,deposit_instruction_image")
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
      depositInstructionImage: (data as Record<string, unknown>).deposit_instruction_image as string | undefined || "",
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
    depositInstructionImage,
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
    depositInstructionImage?: string;
  };

  try {
    const publicPayload: Record<string, unknown> = {};
    if (usdtWallet !== undefined) publicPayload.usdt_wallet = usdtWallet;
    if (btcWallet !== undefined) publicPayload.btc_wallet = btcWallet;
    if (ethWallet !== undefined) publicPayload.eth_wallet = ethWallet;
    if (goldWallet !== undefined) publicPayload.gold_wallet = goldWallet;
    if (minDeposit !== undefined) publicPayload.min_deposit = minDeposit;
    if (termsAndConditions !== undefined) publicPayload.terms_and_conditions = termsAndConditions;
    if (privacyPolicy !== undefined) publicPayload.privacy_policy = privacyPolicy;
    if (supportWhatsapp !== undefined) publicPayload.support_whatsapp = supportWhatsapp;
    if (supportTelegram !== undefined) publicPayload.support_telegram = supportTelegram;
    if (depositInstructionImage !== undefined) publicPayload.deposit_instruction_image = depositInstructionImage;

    if (Object.keys(publicPayload).length > 0) {
      const { data: existingSettings } = await supabase
        .from("system_settings")
        .select("id")
        .limit(1)
        .single();

      if (existingSettings) {
        await supabase
          .from("system_settings")
          .update(publicPayload)
          .eq("id", existingSettings.id);
      } else {
        await supabase.from("system_settings").insert(publicPayload);
      }
    }

    const secretsPayload: Record<string, unknown> = {};
    if (telegramBotToken !== undefined) secretsPayload.telegram_bot_token = telegramBotToken;
    if (adminTelegramId !== undefined) secretsPayload.admin_telegram_id = adminTelegramId;

    if (Object.keys(secretsPayload).length > 0) {
      const { data: existingSecrets } = await supabase
        .from("admin_secrets")
        .select("id")
        .limit(1)
        .single();

      if (existingSecrets) {
        await supabase
          .from("admin_secrets")
          .update(secretsPayload)
          .eq("id", existingSecrets.id);
      } else {
        await supabase.from("admin_secrets").insert(secretsPayload);
      }
    }

    return res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Update settings error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
