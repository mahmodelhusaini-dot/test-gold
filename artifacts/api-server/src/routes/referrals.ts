import { Router } from "express";
import { supabase } from "../lib/supabase";
import { requireAuth } from "./profile";

const router = Router();

function generateReferralCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

async function ensureReferralCode(userId: string): Promise<string> {
  // Try up to 5 unique codes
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
  // Fallback: userId prefix (always unique)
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
    // Read referral commission rate from settings (default 10%)
    const { data: settings } = await supabase
      .from("system_settings")
      .select("referral_commission_rate")
      .limit(1)
      .maybeSingle();
    const commissionRate = Number((settings as Record<string, unknown> | null)?.referral_commission_rate ?? 10) / 100;

    const { data: profile } = await supabase
      .from("profiles")
      .select("referral_code")
      .eq("id", userId)
      .single();

    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }

    // Backfill: auto-generate a referral code for users who don't have one
    if (!profile.referral_code) {
      profile.referral_code = await ensureReferralCode(userId);
    }

    const { data: referrals } = await supabase
      .from("profiles")
      .select("id, full_name, created_at, total_invested")
      .eq("referred_by", userId);

    const now = new Date();

    const referralTeam = await Promise.all(
      (referrals || []).map(async (r) => {
        const { data: stakeTransactions } = await supabase
          .from("transactions")
          .select("id, amount, status, created_at, metadata, plan_id, staking_plans(duration_days, apy_rate)")
          .eq("user_id", r.id)
          .eq("type", "stake")
          .neq("status", "cancelled")
          .neq("status", "rejected");

        let earnedCommission = 0;
        let pendingCommission = 0;

        for (const tx of stakeTransactions || []) {
          const plan = tx.staking_plans as unknown as { duration_days: number; apy_rate: number } | null;
          const durationDays = plan?.duration_days ?? (tx.metadata?.duration_days as number) ?? 30;
          const apyRate = plan?.apy_rate ?? (tx.metadata?.apy_rate as number) ?? 0;
          const principal = tx.amount;
          const expectedProfit = (principal * apyRate * durationDays) / (365 * 100);

          const startDate = new Date(tx.created_at);
          const endDate = new Date(startDate);
          endDate.setDate(endDate.getDate() + durationDays);

          const isApproved = tx.status === "approved";
          const isCycleComplete = now >= endDate;

          // Commission is a platform bonus to the referrer — not deducted from the investor.
          // Earned only when the plan cycle is fully complete.
          if (isApproved && isCycleComplete) {
            earnedCommission += expectedProfit * commissionRate;
          } else if (isApproved && !isCycleComplete) {
            pendingCommission += expectedProfit * commissionRate;
          } else if (tx.status === "pending") {
            pendingCommission += expectedProfit * commissionRate;
          }
        }

        return {
          id: r.id,
          fullName: r.full_name || "Unknown",
          joinedAt: r.created_at,
          totalInvested: r.total_invested || 0,
          commission: pendingCommission + earnedCommission,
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
    const totalEarnedCommission = referralTeam.reduce(
      (sum, m) => sum + m.earnedCommission,
      0,
    );

    return res.json({
      referralCode: profile.referral_code,
      totalReferrals,
      pendingCommission: totalPendingCommission,
      paidCommission: totalEarnedCommission,
      team: referralTeam,
    });
  } catch (err) {
    req.log.error({ err }, "Get referrals error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
