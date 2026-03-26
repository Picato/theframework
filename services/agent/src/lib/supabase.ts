import { createClient } from "@supabase/supabase-js";
import { config } from "../config.js";

/**
 * Supabase admin client — uses service role key, bypasses RLS.
 * Used exclusively by the agent backend service. Never expose to browser.
 */
export const supabase = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});
