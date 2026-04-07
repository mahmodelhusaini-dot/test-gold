import { createClient } from "@supabase/supabase-js";
import { logger } from "./logger";

const SUPABASE_URL = "https://vwfdywbwkaaqyvdmyhty.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ3ZmR5d2J3a2FhcXl2ZG15aHR5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1ODM3NDcsImV4cCI6MjA5MTE1OTc0N30._xmqzdXVS7vf0MIJbPMThNDh7I4DfrG1bMAydDpTcJQ";

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  logger.error("Missing Supabase configuration");
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    autoRefreshToken: true,
    persistSession: false,
  },
});

export function createUserClient(token: string) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
