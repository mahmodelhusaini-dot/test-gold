import app from "./app";
import { logger } from "./lib/logger";
import { distributeMaturedProfits } from "./lib/profitDistributor";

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
