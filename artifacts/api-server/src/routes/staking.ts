import { Router } from "express";
import { supabase } from "../lib/supabase";
import { getUserFromToken } from "./profile";

const router = Router();

router.get("/staking-plans", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("staking_plans")
      .select("*")
      .eq("is_active", true)
      .order("duration_days", { ascending: true });

    if (error) {
      req.log.error({ err: error }, "Get staking plans error");
      return res.status(500).json({ error: "Failed to fetch staking plans" });
    }

    const plans = (data || []).map((p) => ({
      id: p.id,
      name: p.name,
      durationDays: p.duration_days,
      apyRate: p.apy_rate,
      minAmount: p.min_amount,
      isActive: p.is_active,
    }));

    return res.json(plans);
  } catch (err) {
    req.log.error({ err }, "Get staking plans error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/stakes", async (req, res) => {
  const userId = await getUserFromToken(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const { data, error } = await supabase
      .from("transactions")
      .select("*, staking_plans(*)")
      .eq("user_id", userId)
      .eq("type", "stake")
      .order("created_at", { ascending: false });

    if (error) {
      req.log.error({ err: error }, "Get stakes error");
      return res.status(500).json({ error: "Failed to fetch stakes" });
    }

    const stakes = (data || []).map((t) => {
      const plan = t.staking_plans as Record<string, unknown> | null;
      const durationDays = (plan?.duration_days as number) || 30;
      const apyRate = (plan?.apy_rate as number) || 0;
      const startDate = new Date(t.created_at);
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + durationDays);
      const expectedProfit =
        (t.amount * apyRate * durationDays) / (365 * 100);

      return {
        id: t.id,
        userId: t.user_id,
        planId: t.metadata?.plan_id || "",
        planName: (plan?.name as string) || t.metadata?.plan_name || "",
        amount: t.amount,
        expectedProfit,
        apyRate,
        durationDays,
        status: t.status === "approved" ? "active" : (t.status === "cancelled" ? "cancelled" : "active"),
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        createdAt: t.created_at,
      };
    });

    return res.json(stakes);
  } catch (err) {
    req.log.error({ err }, "Get stakes error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/stakes", async (req, res) => {
  const userId = await getUserFromToken(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { planId, amount } = req.body;

  if (!planId || !amount || amount <= 0) {
    return res.status(400).json({ error: "Invalid stake parameters" });
  }

  try {
    const { data: plan, error: planError } = await supabase
      .from("staking_plans")
      .select("*")
      .eq("id", planId)
      .eq("is_active", true)
      .single();

    if (planError || !plan) {
      return res.status(404).json({ error: "Staking plan not found" });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("balance")
      .eq("id", userId)
      .single();

    if (!profile || profile.balance < amount) {
      return res.status(400).json({ error: "Insufficient balance" });
    }

    if (amount < plan.min_amount) {
      return res
        .status(400)
        .json({ error: `Minimum stake amount is ${plan.min_amount}` });
    }

    const { data: transaction, error: txError } = await supabase
      .from("transactions")
      .insert({
        user_id: userId,
        type: "stake",
        amount,
        status: "approved",
        currency: "USDT",
        metadata: { plan_id: planId, plan_name: plan.name },
      })
      .select()
      .single();

    if (txError || !transaction) {
      req.log.error({ err: txError }, "Create stake transaction error");
      return res.status(500).json({ error: "Failed to create stake" });
    }

    await supabase
      .from("profiles")
      .update({
        balance: profile.balance - amount,
        total_invested: (profile as Record<string, unknown> as { total_invested?: number }).total_invested ? (profile as unknown as Record<string, number>).total_invested + amount : amount,
      })
      .eq("id", userId);

    const startDate = new Date(transaction.created_at);
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + plan.duration_days);
    const expectedProfit =
      (amount * plan.apy_rate * plan.duration_days) / (365 * 100);

    return res.json({
      id: transaction.id,
      userId,
      planId,
      planName: plan.name,
      amount,
      expectedProfit,
      apyRate: plan.apy_rate,
      durationDays: plan.duration_days,
      status: "active",
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      createdAt: transaction.created_at,
    });
  } catch (err) {
    req.log.error({ err }, "Create stake error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/stakes/:id/cancel", async (req, res) => {
  const userId = await getUserFromToken(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { id } = req.params;

  try {
    const { data: transaction, error } = await supabase
      .from("transactions")
      .select("*, staking_plans(*)")
      .eq("id", id)
      .eq("user_id", userId)
      .eq("type", "stake")
      .neq("status", "cancelled")
      .single();

    if (error || !transaction) {
      return res.status(404).json({ error: "Stake not found" });
    }

    await supabase
      .from("transactions")
      .update({ status: "cancelled" })
      .eq("id", id);

    const { data: profile } = await supabase
      .from("profiles")
      .select("balance")
      .eq("id", userId)
      .single();

    if (profile) {
      await supabase
        .from("profiles")
        .update({ balance: profile.balance + transaction.amount })
        .eq("id", userId);
    }

    const plan = transaction.staking_plans as Record<string, unknown> | null;

    return res.json({
      id: transaction.id,
      userId,
      planId: transaction.metadata?.plan_id || "",
      planName: (plan?.name as string) || "",
      amount: transaction.amount,
      expectedProfit: 0,
      apyRate: (plan?.apy_rate as number) || 0,
      durationDays: (plan?.duration_days as number) || 30,
      status: "cancelled",
      startDate: transaction.created_at,
      endDate: transaction.created_at,
      createdAt: transaction.created_at,
    });
  } catch (err) {
    req.log.error({ err }, "Cancel stake error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
