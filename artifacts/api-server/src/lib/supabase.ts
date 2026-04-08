import { createClient } from "@supabase/supabase-js";
import { logger } from "./logger";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL) {
  logger.error(
    "SUPABASE_URL is not set. " +
    "Set the SUPABASE_URL environment variable and restart.",
  );
  process.exit(1);
}

if (!SUPABASE_ANON_KEY) {
  logger.error(
    "SUPABASE_ANON_KEY is not set. " +
    "Set the SUPABASE_ANON_KEY environment variable and restart.",
  );
  process.exit(1);
}

if (!SUPABASE_SERVICE_ROLE_KEY) {
  logger.error(
    "SUPABASE_SERVICE_ROLE_KEY is not set. " +
    "All privileged database operations will fail. " +
    "Set the SUPABASE_SERVICE_ROLE_KEY environment variable and restart.",
  );
  process.exit(1);
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

export const supabaseAuth = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

export async function getUserIdFromToken(token: string): Promise<string | null> {
  const {
    data: { user },
    error,
  } = await supabaseAuth.auth.getUser(token);
  if (error || !user) return null;
  return user.id;
}
