import { supabase } from "./supabase";
import { logger } from "./logger";

export interface DistributionResult {
  processed: number;
  errors: number;
  details: {
    stakeId: string;
    userId: string;
    principal: number;
    profit: number;
    payout: number;
    status: "ok" | "error";
    error?: string;
  }[];
}

/**
 * Finds all matured stakes (status='approved' AND computed endDate ≤ now),
 * atomically marks each as 'completed', then credits principal + profit
 * to the user's balance.
 *
 * IDEMPOTENCY: The UPDATE ... WHERE status='approved' is the lock.
 * If another process already set status='completed', the UPDATE matches
 * zero rows and we skip that stake entirely — preventing double payouts.
 *
 * Requires DB constraint: status IN (..., 'completed')
 * Run supabase-migration-v3.sql once before deploying.
 */
/**
 * Settles any matured stakes for a single user immediately.
 * Called automatically when a user fetches their profile so balances are
 * always up-to-date without waiting for the background scheduler.
 */
export async function settleMaturedStakesForUser(userId: string): Promise<void> {
  try {
    const { data: stakes } = await supabase
      .from("transactions")
      .select("*")
      .eq("type", "stake")
      .eq("status", "approved")
      .eq("user_id", userId);

    if (!stakes || stakes.length === 0) return;

    const now = new Date();
    const matured = stakes.filter((s) => {
      const meta = (s.metadata as Record<string, unknown>) || {};
      const durationDays = Number(meta.duration_days) || 30;
      const endDate = new Date(s.created_at);
      endDate.setDate(endDate.getDate() + durationDays);
      return endDate <= now;
    });

    if (matured.length === 0) return;

    // Reuse the full distribution loop — it is already idempotent
    await distributeMaturedProfits();
  } catch (err) {
    logger.warn({ err, userId }, "settleMaturedStakesForUser: error (non-fatal)");
  }
}

export async function distributeMaturedProfits(): Promise<DistributionResult> {
  const result: DistributionResult = { processed: 0, errors: 0, details: [] };

  try {
    // Fetch only approved stake transactions
    const { data: stakes, error: fetchErr } = await supabase
      .from("transactions")
      .select("*")
      .eq("type", "stake")
      .eq("status", "approved");

    if (fetchErr) {
      logger.error({ err: fetchErr }, "distributeMaturedProfits: fetch error");
      return result;
    }

    if (!stakes || stakes.length === 0) return result;

    const now = new Date();

    for (const stake of stakes) {
      const meta = (stake.metadata as Record<string, unknown>) || {};
      const durationDays = Number(meta.duration_days) || 30;
      const apyRate = Number(meta.apy_rate) || 0;

      const startDate = new Date(stake.created_at);
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + durationDays);

      // Skip stakes that haven't matured yet
      if (endDate > now) continue;

      const principal = Number(stake.amount) || 0;
      const profit = parseFloat(
        ((principal * apyRate * durationDays) / (365 * 100)).toFixed(2),
      );
      const payout = parseFloat((principal + profit).toFixed(2));

      try {
        // ── STEP 1: Atomically claim this stake ───────────────────────────
        // Update status → 'completed' WHERE status is still 'approved'.
        // If another process beat us here, the update returns no rows → skip.
        const { data: claimed, error: claimErr } = await supabase
          .from("transactions")
          .update({
            status: "completed",
            metadata: { ...meta, matured_at: now.toISOString() },
          })
          .eq("id", stake.id)
          .eq("status", "approved")   // ← race-condition guard
          .select("id");

        if (claimErr) {
          logger.warn({ stakeId: stake.id, err: claimErr }, "distributeMaturedProfits: claim error");
          result.errors++;
          result.details.push({ stakeId: stake.id, userId: stake.user_id, principal, profit, payout, status: "error", error: claimErr.message });
          continue;
        }

        // No rows updated → already processed by another run
        if (!claimed || claimed.length === 0) {
          logger.info({ stakeId: stake.id }, "distributeMaturedProfits: already claimed, skipping");
          continue;
        }

        // ── STEP 2: Fetch current profile balances ────────────────────────
        const { data: profile } = await supabase
          .from("profiles")
          .select("balance, total_invested, total_profit")
          .eq("id", stake.user_id)
          .single();

        const currentBalance  = Number(profile?.balance)        || 0;
        const currentInvested = Number(profile?.total_invested)  || 0;
        const currentProfit   = Number(profile?.total_profit)    || 0;

        // ── STEP 3: Create reward transaction for the profit portion ──────
        if (profit > 0) {
          const { error: rewardErr } = await supabase.from("transactions").insert({
            user_id: stake.user_id,
            type: "reward",
            amount: profit,
            status: "approved",
            currency: stake.currency || "USDT",
            metadata: {
              stake_id: stake.id,
              plan_name: meta.plan_name || "",
              apy_rate: apyRate,
              duration_days: durationDays,
              principal,
            },
          });
          if (rewardErr) {
            logger.warn({ stakeId: stake.id, err: rewardErr }, "distributeMaturedProfits: reward insert error");
          }
        }

        // ── STEP 4: Credit balance + update totals ────────────────────────
        const { error: profileErr } = await supabase
          .from("profiles")
          .update({
            balance: parseFloat((currentBalance + payout).toFixed(2)),
            total_invested: parseFloat(Math.max(0, currentInvested - principal).toFixed(2)),
            total_profit: parseFloat((currentProfit + profit).toFixed(2)),
          })
          .eq("id", stake.user_id);

        if (profileErr) {
          logger.error({ stakeId: stake.id, err: profileErr }, "distributeMaturedProfits: profile update error");
          result.errors++;
          result.details.push({ stakeId: stake.id, userId: stake.user_id, principal, profit, payout, status: "error", error: profileErr.message });
          continue;
        }

        // ── STEP 5: Referral commission ───────────────────────────────────
        // Credit the referrer only once per stake (referral_logs is the idempotency guard).
        try {
          const { data: userProfile } = await supabase
            .from("profiles")
            .select("referred_by")
            .eq("id", stake.user_id)
            .single();

          if (userProfile?.referred_by) {
            const referrerId = userProfile.referred_by as string;

            // Idempotency: skip if this stake was already paid
            const { data: existingLog } = await supabase
              .from("referral_logs")
              .select("id")
              .eq("stake_id", stake.id)
              .limit(1)
              .maybeSingle();

            if (!existingLog) {
              // Fetch commission rate from settings (default 10%)
              const { data: settingsRow } = await supabase
                .from("system_settings")
                .select("referral_commission_rate")
                .limit(1)
                .maybeSingle();
              const commissionRate = Number((settingsRow as Record<string, unknown> | null)?.referral_commission_rate ?? 10) / 100;
              const commissionAmount = parseFloat((profit * commissionRate).toFixed(2));

              if (commissionAmount > 0) {
                // Fetch referrer's current balance
                const { data: referrerProfile } = await supabase
                  .from("profiles")
                  .select("balance")
                  .eq("id", referrerId)
                  .single();
                const referrerBalance = Number(referrerProfile?.balance) || 0;

                // Credit the referrer's balance
                await supabase
                  .from("profiles")
                  .update({ balance: parseFloat((referrerBalance + commissionAmount).toFixed(2)) })
                  .eq("id", referrerId);

                // Log the commission (unique per stake_id — prevents double-pay)
                await supabase.from("referral_logs").insert({
                  referrer_id: referrerId,
                  referred_user_id: stake.user_id,
                  stake_id: stake.id,
                  commission_amount: commissionAmount,
                  status: "paid",
                });

                // Create a visible commission transaction for the referrer
                await supabase.from("transactions").insert({
                  user_id: referrerId,
                  type: "commission",
                  amount: commissionAmount,
                  status: "approved",
                  currency: stake.currency || "USDT",
                  metadata: {
                    referred_user_id: stake.user_id,
                    stake_id: stake.id,
                    commission_rate: commissionRate,
                    profit,
                    principal,
                  },
                });

                logger.info(
                  { stakeId: stake.id, referrerId, commissionAmount },
                  "distributeMaturedProfits: referral commission credited",
                );
              }
            }
          }
        } catch (refErr) {
          // Non-fatal: log but don't block the main distribution
          logger.warn({ err: refErr, stakeId: stake.id }, "distributeMaturedProfits: referral commission step failed");
        }

        result.processed++;
        result.details.push({
          stakeId: stake.id,
          userId: stake.user_id,
          principal,
          profit,
          payout,
          status: "ok",
        });

        logger.info(
          { stakeId: stake.id, userId: stake.user_id, principal, profit, payout },
          "distributeMaturedProfits: stake completed → balance credited",
        );
      } catch (innerErr) {
        result.errors++;
        result.details.push({
          stakeId: stake.id,
          userId: stake.user_id,
          principal,
          profit,
          payout,
          status: "error",
          error: String(innerErr),
        });
        logger.error({ err: innerErr, stakeId: stake.id }, "distributeMaturedProfits: inner error");
      }
    }
  } catch (outerErr) {
    logger.error({ err: outerErr }, "distributeMaturedProfits: outer error");
  }

  if (result.processed > 0 || result.errors > 0) {
    logger.info(
      { processed: result.processed, errors: result.errors },
      "distributeMaturedProfits: run complete",
    );
  }

  return result;
}
