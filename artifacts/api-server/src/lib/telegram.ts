import { logger } from "./logger";

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  message: string,
): Promise<void> {
  if (!botToken || !chatId) {
    logger.warn("Telegram bot token or chat ID not configured, skipping alert");
    return;
  }

  try {
    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        parse_mode: "HTML",
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      logger.error({ status: response.status, text }, "Telegram API error");
    }
  } catch (err) {
    logger.error({ err }, "Failed to send Telegram message");
  }
}

export function formatRegistrationAlert(
  fullName: string,
  email: string,
  phone: string,
): string {
  return `🆕 <b>تسجيل مستخدم جديد</b>\n\nالاسم: ${fullName}\nالبريد: ${email}\nالهاتف: ${phone}`;
}

export function formatDepositAlert(
  fullName: string,
  amount: number,
  currency: string,
  txHash: string,
): string {
  return `💰 <b>طلب إيداع جديد</b>\n\nالمستخدم: ${fullName}\nالمبلغ: ${amount} ${currency}\nHash: ${txHash}`;
}

export function formatWithdrawalAlert(
  fullName: string,
  amount: number,
  currency: string,
  walletAddress: string,
): string {
  return `💸 <b>طلب سحب جديد</b>\n\nالمستخدم: ${fullName}\nالمبلغ: ${amount} ${currency}\nالمحفظة: ${walletAddress}`;
}
