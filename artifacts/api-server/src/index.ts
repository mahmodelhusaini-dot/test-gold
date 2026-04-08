import app from "./app";
import { logger } from "./lib/logger";
import { distributeMaturedProfits } from "./lib/profitDistributor";
import { supabase } from "./lib/supabase";

/**
 * Auto-approve any stakes that were stuck in 'pending' status.
 * Staking is instant — this is a safety-net migration for legacy data.
 */
async function autoApprovePendingStakes(): Promise<void> {
  try {
    const { data, error } = await supabase
      .from("transactions")
      .update({ status: "approved" })
      .eq("type", "stake")
      .eq("status", "pending")
      .select("id");

    if (error) {
      logger.warn({ err: error }, "autoApprovePendingStakes: update error");
      return;
    }

    if (data && data.length > 0) {
      logger.info({ count: data.length }, "autoApprovePendingStakes: approved pending stakes");
    }
  } catch (err) {
    logger.error({ err }, "autoApprovePendingStakes: unexpected error");
  }
}

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // ── Auto-approve any legacy pending stakes (staking is instant) ──────────
  autoApprovePendingStakes().catch((e) =>
    logger.error({ err: e }, "Startup auto-approve stakes error"),
  );

  // ── Profit Distribution Scheduler ────────────────────────────────────────
  // Runs immediately on startup, then every 5 minutes.
  // Idempotent: each matured stake is tagged with metadata.matured_at so it
  // is never distributed twice.
  distributeMaturedProfits().catch((e) =>
    logger.error({ err: e }, "Startup profit distribution error"),
  );

  setInterval(() => {
    distributeMaturedProfits().catch((e) =>
      logger.error({ err: e }, "Scheduled profit distribution error"),
    );
  }, 5 * 60 * 1000); // every 5 minutes
});
