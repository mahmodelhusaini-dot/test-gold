import { Router } from "express";
import { supabase } from "../lib/supabase";
import { requireAuth } from "./profile";
import {
  sendTelegramMessage,
  sendTelegramPhoto,
  formatDepositAlert,
  formatWithdrawalAlert,
} from "../lib/telegram";

const router = Router();

async function getAdminSecrets() {
  const { data } = await supabase.from("admin_secrets").select("*").limit(1).single();
  return data;
}

async function getMinDeposit(): Promise<number> {
  const { data } = await supabase
    .from("system_settings")
    .select("min_deposit")
    .limit(1)
    .single();
  return data?.min_deposit || 50;
}

// ── Generate signed upload URL for direct client-to-Supabase upload ────────
// Client calls this first, then PUTs the image directly to Supabase (no proxy).
router.get("/upload/deposit-proof/signed-url", async (req, res) => {
  const userId = await requireAuth(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const uniqueId = crypto.randomUUID();
    const path = `proof-${uniqueId}.jpg`;

    const { data: signedData, error: signedError } = await supabase.storage
      .from("deposit-proofs")
      .createSignedUploadUrl(path);

    if (signedError || !signedData) {
      req.log.error({ err: signedError }, "Failed to create signed upload URL");
      return res.status(500).json({ error: signedError?.message || "Failed to create upload URL" });
    }

    const { data: publicData } = supabase.storage
      .from("deposit-proofs")
      .getPublicUrl(path);

    return res.json({
      signedUrl: signedData.signedUrl,
      token: signedData.token,
      path,
      publicUrl: publicData.publicUrl,
    });
  } catch (err) {
    req.log.error({ err }, "Signed upload URL error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Legacy base64 upload (fallback if signed URL approach fails) ────────────
router.post("/upload/deposit-proof", async (req, res) => {
  const userId = await requireAuth(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { imageBase64 } = req.body as { imageBase64?: string };

  if (!imageBase64) {
    return res.status(400).json({ error: "Missing imageBase64" });
  }

  try {
    const buffer = Buffer.from(imageBase64, "base64");
    const uniqueId = crypto.randomUUID();
    const fileName = `proof-${uniqueId}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from("deposit-proofs")
      .upload(fileName, buffer, { contentType: "image/jpeg", upsert: true });

    if (uploadError) {
      req.log.error({ err: uploadError }, "Supabase Storage upload error");
      return res.status(500).json({ error: uploadError.message || "Upload failed" });
    }

    const { data: urlData } = supabase.storage
      .from("deposit-proofs")
      .getPublicUrl(fileName);

    return res.json({ url: urlData.publicUrl });
  } catch (err) {
    req.log.error({ err }, "Upload deposit proof error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Get user transactions ──────────────────────────────────────────────────
router.get("/transactions", async (req, res) => {
  const userId = await requireAuth(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .eq("user_id", userId)
      .neq("type", "stake")
      .order("created_at", { ascending: false });

    if (error) {
      req.log.error({ err: error }, "Get transactions error");
      return res.status(500).json({ error: "Failed to fetch transactions" });
    }

    const transactions = (data || []).map((t) => ({
      id: t.id,
      userId: t.user_id,
      type: t.type,
      amount: t.amount,
      status: t.status,
      currency: t.currency,
      txHash: t.tx_hash,
      proofImageUrl: (t as Record<string, unknown>).proof_image_url as string | null,
      walletAddress: t.wallet_address,
      notes: t.notes,
      createdAt: t.created_at,
    }));

    return res.json(transactions);
  } catch (err) {
    req.log.error({ err }, "Get transactions error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Create deposit ─────────────────────────────────────────────────────────
router.post("/transactions/deposit", async (req, res) => {
  const userId = await requireAuth(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { amount, currency, txHash, proofImageUrl } = req.body as {
    amount: number;
    currency?: string;
    txHash?: string;
    proofImageUrl?: string;
  };

  if (!amount) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  if (amount <= 0) {
    return res.status(400).json({ error: "Invalid amount" });
  }

  if (!proofImageUrl) {
    return res.status(400).json({ error: "Proof of transfer image is required" });
  }

  // Validate proofImageUrl is from trusted Supabase Storage (prevent SSRF / invalid URLs)
  try {
    const parsed = new URL(proofImageUrl);
    const isTrusted = parsed.hostname.endsWith(".supabase.co") || parsed.hostname.endsWith(".supabase.in");
    if (!isTrusted) {
      return res.status(400).json({ error: "Invalid proof image URL" });
    }
  } catch {
    return res.status(400).json({ error: "Invalid proof image URL format" });
  }

  try {
    const minDeposit = await getMinDeposit();

    if (amount < minDeposit) {
      return res
        .status(400)
        .json({ error: `Minimum deposit is $${minDeposit}` });
    }

    const depositCurrency = currency || "USDT";

    const { data: transaction, error } = await supabase
      .from("transactions")
      .insert({
        user_id: userId,
        type: "deposit",
        amount,
        status: "pending",
        currency: depositCurrency,
        tx_hash: txHash || null,
        proof_image_url: proofImageUrl || null,
      } as Record<string, unknown>)
      .select()
      .single();

    if (error || !transaction) {
      req.log.error({ err: error }, "Create deposit error");
      return res.status(500).json({ error: "Failed to create deposit" });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", userId)
      .single();

    const userName = profile?.full_name || "Unknown";
    const alertCaption = `🔔 <b>إيداع يدوي جديد</b>\n\nالمستخدم: ${userName}\nالمبلغ: ${amount} ${depositCurrency}\nنوع الشبكة: TRC-20`;

    const adminSecrets = await getAdminSecrets();
    if (adminSecrets?.telegram_bot_token && adminSecrets?.admin_telegram_id) {
      if (proofImageUrl) {
        // Send photo with caption
        sendTelegramPhoto(
          adminSecrets.telegram_bot_token,
          adminSecrets.admin_telegram_id,
          proofImageUrl,
          alertCaption,
        );
      } else {
        // Fallback: text only
        sendTelegramMessage(
          adminSecrets.telegram_bot_token,
          adminSecrets.admin_telegram_id,
          formatDepositAlert(
            userName,
            amount,
            depositCurrency,
            txHash,
          ),
        );
      }
    }

    return res.json({
      id: transaction.id,
      userId,
      type: "deposit",
      amount,
      status: "pending",
      currency: depositCurrency,
      txHash: txHash || null,
      proofImageUrl: proofImageUrl || null,
      walletAddress: null,
      notes: null,
      createdAt: transaction.created_at,
    });
  } catch (err) {
    req.log.error({ err }, "Create deposit error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Create withdrawal ──────────────────────────────────────────────────────
router.post("/transactions/withdraw", async (req, res) => {
  const userId = await requireAuth(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { amount, currency, walletAddress } = req.body as {
    amount: number;
    currency: string;
    walletAddress: string;
  };

  if (!amount || !currency || !walletAddress) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  if (amount <= 0) {
    return res.status(400).json({ error: "Invalid amount" });
  }

  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("balance, full_name")
      .eq("id", userId)
      .single();

    if (!profile || (profile.balance || 0) < amount) {
      return res.status(400).json({ error: "Insufficient balance" });
    }

    const { data: transaction, error } = await supabase
      .from("transactions")
      .insert({
        user_id: userId,
        type: "withdrawal",
        amount,
        status: "pending",
        currency,
        wallet_address: walletAddress,
      })
      .select()
      .single();

    if (error || !transaction) {
      req.log.error({ err: error }, "Create withdrawal error");
      return res.status(500).json({ error: "Failed to create withdrawal" });
    }

    await supabase
      .from("profiles")
      .update({ balance: (profile.balance || 0) - amount })
      .eq("id", userId);

    const settings = await getAdminSecrets();
    if (settings?.telegram_bot_token && settings?.admin_telegram_id) {
      sendTelegramMessage(
        settings.telegram_bot_token,
        settings.admin_telegram_id,
        formatWithdrawalAlert(
          profile.full_name || "Unknown",
          amount,
          currency,
          walletAddress,
        ),
      );
    }

    return res.json({
      id: transaction.id,
      userId,
      type: "withdrawal",
      amount,
      status: "pending",
      currency,
      txHash: null,
      proofImageUrl: null,
      walletAddress,
      notes: null,
      createdAt: transaction.created_at,
    });
  } catch (err) {
    req.log.error({ err }, "Create withdrawal error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

async function requireAdmin(authHeader: string | undefined): Promise<string | null> {
  const userId = await requireAuth(authHeader);
  if (!userId) return null;
  const { data } = await supabase.from("profiles").select("is_admin").eq("id", userId).single();
  return data?.is_admin === true ? userId : null;
}

router.get("/admin/transactions", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  try {
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) return res.status(500).json({ error: "Failed to fetch transactions" });

    return res.json(
      (data || []).map((t) => ({
        id: t.id,
        userId: t.user_id,
        type: t.type,
        amount: t.amount,
        status: t.status,
        currency: t.currency,
        txHash: t.tx_hash,
        proofImageUrl: (t as Record<string, unknown>).proof_image_url as string | null,
        walletAddress: t.wallet_address,
        notes: t.notes,
        metadata: t.metadata,
        planId: t.plan_id,
        createdAt: t.created_at,
      })),
    );
  } catch (err) {
    req.log.error({ err }, "Admin get transactions error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/transactions/:id/approve", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  const { id } = req.params;
  try {
    const { data: tx, error: txErr } = await supabase
      .from("transactions")
      .select("*")
      .eq("id", id)
      .single();

    if (txErr || !tx) return res.status(404).json({ error: "Transaction not found" });
    if (tx.status !== "pending") return res.status(400).json({ error: "Transaction is not pending" });

    await supabase.from("transactions").update({ status: "approved", updated_at: new Date().toISOString() }).eq("id", id);

    if (tx.type === "deposit") {
      const { data: profile } = await supabase.from("profiles").select("balance").eq("id", tx.user_id).single();
      await supabase.from("profiles").update({ balance: (profile?.balance || 0) + tx.amount }).eq("id", tx.user_id);
    }

    if (tx.type === "stake") {
      const { data: profile } = await supabase.from("profiles").select("balance, total_invested").eq("id", tx.user_id).single();
      await supabase.from("profiles").update({
        balance: Math.max(0, (profile?.balance || 0) - tx.amount),
        total_invested: (profile?.total_invested || 0) + tx.amount,
      }).eq("id", tx.user_id);
    }

    return res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Approve transaction error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/transactions/:id/reject", async (req, res) => {
  const adminId = await requireAdmin(req.headers.authorization);
  if (!adminId) return res.status(403).json({ error: "Forbidden" });

  const { id } = req.params;
  try {
    const { data: tx, error: txErr } = await supabase
      .from("transactions")
      .select("*")
      .eq("id", id)
      .single();

    if (txErr || !tx) return res.status(404).json({ error: "Transaction not found" });
    if (tx.status !== "pending") return res.status(400).json({ error: "Transaction is not pending" });

    await supabase.from("transactions").update({ status: "rejected", updated_at: new Date().toISOString() }).eq("id", id);

    if (tx.type === "withdrawal") {
      const { data: profile } = await supabase.from("profiles").select("balance").eq("id", tx.user_id).single();
      await supabase.from("profiles").update({ balance: (profile?.balance || 0) + tx.amount }).eq("id", tx.user_id);
    }

    return res.json({ success: true });
  } catch (err) {
    req.log.error({ err }, "Reject transaction error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
