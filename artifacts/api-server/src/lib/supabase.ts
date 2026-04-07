import { createClient } from "@supabase/supabase-js";
import { logger } from "./logger";

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  "https://vwfdywbwkaaqyvdmyhty.supabase.co";

const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ3ZmR5d2J3a2FhcXl2ZG15aHR5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1ODM3NDcsImV4cCI6MjA5MTE1OTc0N30._xmqzdXVS7vf0MIJbPMThNDh7I4DfrG1bMAydDpTcJQ";

const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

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
