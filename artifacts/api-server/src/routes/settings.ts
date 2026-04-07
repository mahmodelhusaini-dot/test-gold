import { Router } from "express";
import { supabase } from "../lib/supabase";

const router = Router();

const DEFAULT_SETTINGS = {
  usdtWallet: "TRX7NHqjeKQxGTCi8q8ZY4pL5GBXsciMPD",
  btcWallet: "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh",
  ethWallet: "0x71C7656EC7ab88b098defB751B7401B5f6d8976F",
  goldWallet: "gold_wallet_address_placeholder",
  minDeposit: 50,
  telegramBotToken: "",
  adminTelegramId: "",
  termsAndConditions:
    "شروط وأحكام منصة Golden Stake\n\nبالتسجيل في هذه المنصة، أنت توافق على جميع الشروط والأحكام المذكورة. العوائد المذكورة تقديرية وغير مضمونة. قد تتضمن الاستثمارات في العملات المشفرة مخاطر عالية.",
  privacyPolicy:
    "سياسة الخصوصية لمنصة Golden Stake\n\nنحن نحترم خصوصيتك ونلتزم بحماية بياناتك الشخصية وفقاً للقوانين المعمول بها.",
  supportWhatsapp: "+1234567890",
  supportTelegram: "@goldenstake_support",
};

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
      telegramBotToken: data.telegram_bot_token || "",
      adminTelegramId: data.admin_telegram_id || "",
      termsAndConditions:
        data.terms_and_conditions || DEFAULT_SETTINGS.termsAndConditions,
      privacyPolicy: data.privacy_policy || DEFAULT_SETTINGS.privacyPolicy,
      supportWhatsapp: data.support_whatsapp || DEFAULT_SETTINGS.supportWhatsapp,
      supportTelegram: data.support_telegram || DEFAULT_SETTINGS.supportTelegram,
    });
  } catch (err) {
    req.log.error({ err }, "Get settings error");
    return res.json(DEFAULT_SETTINGS);
  }
});

export default router;
