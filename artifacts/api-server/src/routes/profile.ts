import { Router } from "express";
import { supabase } from "../lib/supabase";

const router = Router();

async function getUserFromToken(
  authHeader: string | undefined,
): Promise<string | null> {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.replace("Bearer ", "");

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);
  if (error || !user) return null;
  return user.id;
}

router.get("/", async (req, res) => {
  const userId = await getUserFromToken(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();

    if (error || !data) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({
      id: data.id,
      email: data.email,
      fullName: data.full_name,
      phone: data.phone,
      balance: data.balance || 0,
      totalInvested: data.total_invested || 0,
      totalProfit: data.total_profit || 0,
      referralCode: data.referral_code,
      referredBy: data.referred_by,
      profitBonus: data.profit_bonus || 0,
      createdAt: data.created_at,
    });
  } catch (err) {
    req.log.error({ err }, "Get profile error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export { getUserFromToken };
export default router;
