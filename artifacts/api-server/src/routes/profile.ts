import { Router } from "express";
import { supabase, getUserIdFromToken } from "../lib/supabase";
import { settleMaturedStakesForUser } from "../lib/profitDistributor";

const router = Router();

router.get("/", async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const token = authHeader.replace("Bearer ", "");
  const userId = await getUserIdFromToken(token);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    // Auto-settle any matured stakes for this user so balance is always accurate
    await settleMaturedStakesForUser(userId);

    const [{ data, error }, { data: authUserData }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).single(),
      supabase.auth.admin.getUserById(userId),
    ]);

    if (error || !data) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({
      id: data.id,
      email: authUserData?.user?.email ?? "",
      fullName: data.full_name,
      phone: data.phone,
      balance: data.balance || 0,
      totalInvested: data.total_invested || 0,
      totalProfit: data.total_profit || 0,
      referralCode: data.referral_code,
      referredBy: data.referred_by,
      profitBonus: data.profit_bonus || 0,
      isAdmin: data.is_admin === true,
      createdAt: data.created_at,
    });
  } catch (err) {
    req.log.error({ err }, "Get profile error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export async function requireAuth(
  authHeader: string | undefined,
): Promise<string | null> {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.replace("Bearer ", "");
  return getUserIdFromToken(token);
}

export default router;
