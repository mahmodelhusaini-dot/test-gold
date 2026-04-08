import { Router } from "express";
import { supabase } from "../lib/supabase";
import { requireAuth } from "./profile";

const router = Router();

function formatPlan(p: {
  id: string;
  name: string;
  duration_days: number;
  apy_rate: number;
  min_amount: number;
  is_active: boolean;
}) {
  return {
    id: p.id,
    name: p.name,
    durationDays: p.duration_days,
    apyRate: p.apy_rate,
    minAmount: p.min_amount,
    isActive: p.is_active,
  };
}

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

    return res.json((data || []).map(formatPlan));
  } catch (err) {
    req.log.error({ err }, "Get staking plans error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/staking-plans/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const { data, error } = await supabase
      .from("staking_plans")
      .select("*")
      .eq("id", id)
      .eq("is_active", true)
      .single();

    if (error || !data) {
      return res.status(404).json({ error: "Staking plan not found" });
    }

    return res.json(formatPlan(data));
  } catch (err) {
    req.log.error({ err }, "Get staking plan by ID error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/stakes", async (req, res) => {
  const userId = await requireAuth(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    // Avoid FK join with staking_plans (FK may not exist in DB).
    // Plan info is stored in transaction metadata at creation time.
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .eq("user_id", userId)
      .eq("type", "stake")
      .order("created_at", { ascending: false });

    if (error) {
      req.log.error({ err: error }, "Get stakes error");
      return res.status(500).json({ error: "Failed to fetch stakes" });
    }

    const stakes = (data || []).map((t) => {
      const meta = (t.metadata as Record<string, unknown>) || {};
      const durationDays = Number(meta.duration_days) || 30;
      const apyRate = Number(meta.apy_rate) || 0;
      const startDate = new Date(t.created_at);
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + durationDays);
      const expectedProfit = (t.amount * apyRate * durationDays) / (365 * 100);

      let status: string;
      if (t.status === "completed") {
        status = "completed";
      } else if (t.status === "cancelled") {
        status = "cancelled";
      } else if (t.status === "approved") {
        status = "active";
      } else {
        status = "pending";
      }

      return {
        id: t.id,
        userId: t.user_id,
        planId: t.metadata?.plan_id || "",
        planName: (meta.plan_name as string) || "",
        amount: t.amount,
        expectedProfit,
        apyRate,
        durationDays,
        status,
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
  const userId = await requireAuth(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { planId, amount, disclaimerAccepted } = req.body as {
    planId: string;
    amount: number;
    disclaimerAccepted?: boolean;
  };

  if (!planId || !amount || amount <= 0) {
    return res.status(400).json({ error: "Invalid stake parameters" });
  }

  if (!disclaimerAccepted) {
    return res.status(400).json({
      error: "You must acknowledge the investment risk disclaimer to proceed",
    });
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

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("balance, total_invested")
      .eq("id", userId)
      .single();

    if (profileError || !profile) {
      return res.status(404).json({ error: "Profile not found" });
    }

    if ((profile.balance || 0) < amount) {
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
        plan_id: planId,
        metadata: {
          plan_name: plan.name,
          apy_rate: plan.apy_rate,
          duration_days: plan.duration_days,
        },
      })
      .select()
      .single();

    if (txError || !transaction) {
      req.log.error({ err: txError }, "Create stake transaction error");
      return res.status(500).json({ error: "Failed to create stake" });
    }

    const newBalance = (profile.balance || 0) - amount;
    const newInvested = (profile.total_invested || 0) + amount;

    const { error: balanceError } = await supabase
      .from("profiles")
      .update({
        balance: newBalance,
        total_invested: newInvested,
      })
      .eq("id", userId);

    if (balanceError) {
      req.log.error({ err: balanceError }, "Failed to update balance after stake");
      await supabase.from("transactions").update({ status: "rejected" }).eq("id", transaction.id);
      return res.status(500).json({ error: "Failed to update balance" });
    }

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
  const userId = await requireAuth(req.headers.authorization);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const { id } = req.params;

  try {
    const { data: transaction, error } = await supabase
      .from("transactions")
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .eq("type", "stake")
      .eq("status", "approved")
      .single();

    if (error || !transaction) {
      return res.status(404).json({ error: "Active stake not found or already cancelled" });
    }

    const { error: cancelError } = await supabase
      .from("transactions")
      .update({ status: "cancelled" })
      .eq("id", id)
      .eq("status", "approved")
      .eq("user_id", userId);

    if (cancelError) {
      return res.status(409).json({ error: "Stake could not be cancelled — it may have already been processed" });
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("balance, total_invested")
      .eq("id", userId)
      .single();

    if (profile) {
      const currentBalance = profile.balance || 0;
      const currentInvested = profile.total_invested || 0;
      await supabase
        .from("profiles")
        .update({
          balance: currentBalance + transaction.amount,
          total_invested: Math.max(0, currentInvested - transaction.amount),
        })
        .eq("id", userId);
    }

    const cancelMeta = (transaction.metadata as Record<string, unknown>) || {};
    return res.json({
      id: transaction.id,
      userId,
      planId: (cancelMeta.plan_id as string) || "",
      planName: (cancelMeta.plan_name as string) || "",
      amount: transaction.amount,
      expectedProfit: 0,
      apyRate: Number(cancelMeta.apy_rate) || 0,
      durationDays: Number(cancelMeta.duration_days) || 30,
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
