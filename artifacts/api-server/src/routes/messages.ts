import { Router } from "express";
import { supabase } from "../lib/supabase";
import { requireAuth } from "./profile";
import { sendTelegramMessage } from "../lib/telegram";

const router = Router();

async function requireAdmin(authHeader: string | undefined): Promise<string | null> {
  const userId = await requireAuth(authHeader);
  if (!userId) return null;
  const { data } = await supabase.from("profiles").select("is_admin").eq("id", userId).single();
  return data?.is_admin === true ? userId : null;
}

async function getAdminSecrets() {
  const { data } = await supabase.from("admin_secrets").select("*").limit(1).single();
  return data;
}

// ── User sends a direct message ───────────────────────────────────────────────
router.post("/messages", async (req, res) => {
  const userId = await requireAuth(req.headers.authorization);
  if (!userId) return res.status(401).json({ error: "Unauthorized" });

  const { message } = req.body as { message?: string };
  if (!message || !message.trim()) {
    return res.status(400).json({ error: "الرسالة لا يمكن أن تكون فارغة" });
  }
  if (message.trim().length > 1000) {
    return res.status(400).json({ error: "الرسالة طويلة جداً (الحد 1000 حرف)" });
  }

  try {
    const { error } = await supabase.from("direct_messages").insert({
      user_id: userId,
      message: message.trim(),
    });

    if (error) {
      req.log.error({ err: error }, "Insert direct_message error");
      return res.status(500).json({ error: error.message });
    }

    // Fetch sender name for Telegram notification
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, phone")
      .eq("id", userId)
      .single();

    const secrets = await getAdminSecrets();
    if (secrets?.telegram_bot_token && secrets?.admin_telegram_id) {
      const senderName = profile?.full_name || "مستخدم";
      const phone = profile?.phone || "";
      const tgMsg =
        `💬 <b>رسالة مباشرة جديدة</b>\n\n` +
        `👤 المستخدم: ${senderName}${phone ? `\n📱 الهاتف: ${phone}` : ""}\n\n` +
        `📝 الرسالة:\n${message.trim()}`;
      sendTelegramMessage(
        secrets.telegram_bot_token,
        secrets.admin_telegram_id,
        tgMsg,
      ).catch(() => {});
    }

    return res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Send direct message error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Admin: get all direct messages ───────────────────────────────────────────
router.get("/admin/messages", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  try {
    const { data, error } = await supabase
      .from("direct_messages")
      .select(`
        id,
        message,
        is_read,
        created_at,
        profiles:user_id (
          id,
          full_name,
          phone
        )
      `)
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      req.log.error({ err: error }, "Admin get messages error");
      return res.status(500).json({ error: error.message });
    }

    const messages = (data || []).map((m: Record<string, unknown>) => {
      const profile = m.profiles as { id?: string; full_name?: string; phone?: string } | null;
      return {
        id: m.id,
        message: m.message,
        isRead: m.is_read,
        createdAt: m.created_at,
        userId: profile?.id || null,
        userFullName: profile?.full_name || "—",
        userPhone: profile?.phone || "—",
      };
    });

    return res.json(messages);
  } catch (err) {
    req.log.error({ err }, "Admin get messages error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Admin: mark message as read ───────────────────────────────────────────────
router.patch("/admin/messages/:id/read", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  const { id } = req.params;

  try {
    const { error } = await supabase
      .from("direct_messages")
      .update({ is_read: true })
      .eq("id", id);

    if (error) return res.status(500).json({ error: error.message });
    return res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Mark message read error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
