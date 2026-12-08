import { createClient as createServiceClient } from "@supabase/supabase-js";
import { requireSupabaseServiceEnv } from "@/lib/supabase/env";

export function getServiceSupabase() {
  const { url, key } = requireSupabaseServiceEnv();
  return createServiceClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
