import { Router } from "express";
import { supabase } from "../lib/supabase";
import { requireAuth } from "./profile";

const router = Router();

router.get("/referrals", async (req, res) => {
  const userId = await requireAuth(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("referral_code")
      .eq("id", userId)
      .single();

    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }

    const { data: referrals } = await supabase
      .from("profiles")
      .select("id, full_name, created_at, total_invested, total_profit")
      .eq("referred_by", userId);

    const referralTeam = await Promise.all(
      (referrals || []).map(async (r) => {
        const { data: activeStakes } = await supabase
          .from("stakes")
          .select("id, status, total_return, amount")
          .eq("user_id", r.id)
          .in("status", ["active", "pending"]);

        const { data: completedStakes } = await supabase
          .from("stakes")
          .select("id, total_return, amount")
          .eq("user_id", r.id)
          .eq("status", "completed");

        const completedProfit = (completedStakes || []).reduce((sum, s) => {
          const profit = (s.total_return || 0) - (s.amount || 0);
          return sum + Math.max(0, profit);
        }, 0);

        const pendingProfit = (activeStakes || []).reduce((sum, s) => {
          const expectedReturn = s.total_return || 0;
          const principal = s.amount || 0;
          return sum + Math.max(0, expectedReturn - principal);
        }, 0);

        const earnedCommission = completedProfit * 0.1;
        const pendingCommission = pendingProfit * 0.1;

        return {
          id: r.id,
          fullName: r.full_name || "Unknown",
          joinedAt: r.created_at,
          totalInvested: r.total_invested || 0,
          commission: earnedCommission + pendingCommission,
        };
      }),
    );

    const totalReferrals = referralTeam.length;
    const pendingCommission = referralTeam.reduce(
      (sum, m) => sum + m.commission,
      0,
    );

    return res.json({
      referralCode: profile.referral_code,
      totalReferrals,
      pendingCommission,
      paidCommission: 0,
      team: referralTeam,
    });
  } catch (err) {
    req.log.error({ err }, "Get referrals error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
