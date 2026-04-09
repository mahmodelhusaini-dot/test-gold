import { Router } from "express";
import { supabase } from "../lib/supabase";
import { requireAuth } from "./profile";

const router = Router();

function generateReferralCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

async function ensureReferralCode(userId: string): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const code = generateReferralCode();
    const { data: existing } = await supabase
      .from("profiles")
      .select("id")
      .eq("referral_code", code)
      .maybeSingle();
    if (!existing) {
      await supabase.from("profiles").update({ referral_code: code }).eq("id", userId);
      return code;
    }
  }
  const fallback = userId.replace(/-/g, "").substring(0, 6).toUpperCase();
  await supabase.from("profiles").update({ referral_code: fallback }).eq("id", userId);
  return fallback;
}

router.get("/referrals", async (req, res) => {
  const userId = await requireAuth(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    // ── Commission rate ───────────────────────────────────────────────────
    const { data: settings } = await supabase
      .from("system_settings")
      .select("referral_commission_rate")
      .limit(1)
      .maybeSingle();
    const commissionRate =
      Number((settings as Record<string, unknown> | null)?.referral_commission_rate ?? 10) / 100;

    // ── Referrer's own profile / code ─────────────────────────────────────
    const { data: profile } = await supabase
      .from("profiles")
      .select("referral_code")
      .eq("id", userId)
      .single();

    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }

    if (!profile.referral_code) {
      profile.referral_code = await ensureReferralCode(userId);
    }

    // ── Actual PAID commissions (from real commission transactions) ────────
    // These are the amounts that were already added to the referrer's balance
    // by the profit distributor when a referred user's stake completed.
    const { data: commissionTxs } = await supabase
      .from("transactions")
      .select("amount, metadata")
      .eq("user_id", userId)
      .eq("type", "commission")
      .eq("status", "approved");

    const totalPaidCommission = (commissionTxs || []).reduce(
      (sum, tx) => sum + Number(tx.amount),
      0,
    );

    // Build a set of stake IDs that have already been paid to quickly look up per-member
    const paidStakeIds = new Set(
      (commissionTxs || [])
        .map((tx) => (tx.metadata as Record<string, unknown> | null)?.stake_id as string)
        .filter(Boolean),
    );

    // ── Referred users ────────────────────────────────────────────────────
    const { data: referrals } = await supabase
      .from("profiles")
      .select("id, full_name, created_at, total_invested")
      .eq("referred_by", userId);

    const referralTeam = await Promise.all(
      (referrals || []).map(async (r) => {
        const { data: stakeTransactions } = await supabase
          .from("transactions")
          .select("id, amount, status, created_at, metadata")
          .eq("user_id", r.id)
          .eq("type", "stake")
          .not("status", "in", '("cancelled","rejected")');

        let pendingCommission = 0;
        let earnedCommission = 0;

        for (const tx of stakeTransactions || []) {
          const meta = (tx.metadata as Record<string, unknown>) || {};
          const durationDays = Number(meta.duration_days) || 30;
          const apyRate = Number(meta.apy_rate) || 0;
          const principal = Number(tx.amount) || 0;
          const expectedProfit = (principal * apyRate * durationDays) / (365 * 100);
          const commission = parseFloat((expectedProfit * commissionRate).toFixed(2));

          if (tx.status === "completed") {
            // Investment finished — commission was/will be paid out
            earnedCommission += commission;
          } else if (tx.status === "approved") {
            // Investment still active — commission not yet credited
            pendingCommission += commission;
          }
          // pending / cancelled / rejected → skip
        }

        return {
          id: r.id,
          fullName: r.full_name || "Unknown",
          joinedAt: r.created_at,
          totalInvested: r.total_invested || 0,
          commission: earnedCommission + pendingCommission,
          earnedCommission,
          pendingCommission,
        };
      }),
    );

    const totalReferrals = referralTeam.length;
    const totalPendingCommission = referralTeam.reduce(
      (sum, m) => sum + m.pendingCommission,
      0,
    );

    return res.json({
      referralCode: profile.referral_code,
      totalReferrals,
      // Pending = calculated from active (approved) stakes — NOT yet in balance
      pendingCommission: parseFloat(totalPendingCommission.toFixed(2)),
      // Paid = actual commission transactions credited to referrer's balance
      paidCommission: parseFloat(totalPaidCommission.toFixed(2)),
      team: referralTeam,
    });
  } catch (err) {
    req.log.error({ err }, "Get referrals error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
