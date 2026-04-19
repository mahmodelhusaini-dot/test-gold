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

export async function sendTelegramPhoto(
  botToken: string,
  chatId: string,
  photoUrl: string,
  caption: string,
): Promise<void> {
  if (!botToken || !chatId) {
    logger.warn("Telegram bot token or chat ID not configured, skipping photo alert");
    return;
  }

  // ── Attempt 1: Download image and send as multipart FormData ─────────────
  // Only fetch from trusted domains to prevent SSRF.
  // We validate the URL is from Supabase Storage before fetching server-side.
  const isTrustedStorageUrl = (() => {
    try {
      const parsed = new URL(photoUrl);
      return (
        parsed.hostname.endsWith(".supabase.co") ||
        parsed.hostname.endsWith(".supabase.in")
      );
    } catch {
      return false;
    }
  })();

  if (isTrustedStorageUrl) {
  try {
    const imgResponse = await fetch(photoUrl, {
      signal: AbortSignal.timeout(10_000),
    });

    if (imgResponse.ok) {
      const imgBuffer = await imgResponse.arrayBuffer();
      const contentType = imgResponse.headers.get("content-type") || "image/jpeg";
      const ext = contentType.includes("png") ? "png" : "jpg";

      const form = new FormData();
      form.append("chat_id", chatId);
      form.append("caption", caption);
      form.append("parse_mode", "HTML");
      form.append(
        "photo",
        new Blob([imgBuffer], { type: contentType }),
        `proof.${ext}`,
      );

      const tgResponse = await fetch(
        `https://api.telegram.org/bot${botToken}/sendPhoto`,
        { method: "POST", body: form },
      );

      if (tgResponse.ok) return;
      const errText = await tgResponse.text();
      logger.warn({ status: tgResponse.status, errText }, "Telegram multipart sendPhoto failed, trying URL fallback");
    }
  } catch (err) {
    logger.warn({ err }, "Failed to download proof image for Telegram, trying URL fallback");
  }
  } // end isTrustedStorageUrl

  // ── Attempt 2: Send photo URL directly (works for public Supabase Storage URLs) ──
  try {
    const urlResponse = await fetch(
      `https://api.telegram.org/bot${botToken}/sendPhoto`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          photo: photoUrl,
          caption,
          parse_mode: "HTML",
        }),
      },
    );

    if (urlResponse.ok) return;
    const errText = await urlResponse.text();
    logger.warn({ status: urlResponse.status, errText }, "Telegram URL sendPhoto also failed, falling back to text message");
  } catch (err) {
    logger.warn({ err }, "Telegram URL sendPhoto threw, falling back to text message");
  }

  // ── Fallback: plain text message with link ────────────────────────────────
  await sendTelegramMessage(
    botToken,
    chatId,
    `${caption}\n\n🖼 <a href="${photoUrl}">عرض صورة الإثبات</a>`,
  );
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
  txHash?: string,
): string {
  const base = `🔔 <b>إيداع يدوي جديد</b>\n\nالمستخدم: ${fullName}\nالمبلغ: ${amount} ${currency}\nنوع الشبكة: TRC-20`;
  return txHash ? `${base}\nHash: ${txHash}` : base;
}

export function formatWithdrawalAlert(
  fullName: string,
  amount: number,
  currency: string,
  walletAddress: string,
): string {
  return `💸 <b>طلب سحب جديد</b>\n\nالمستخدم: ${fullName}\nالمبلغ: ${amount} ${currency}\nالمحفظة: ${walletAddress}`;
}
