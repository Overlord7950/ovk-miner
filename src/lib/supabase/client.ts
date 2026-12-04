import { createBrowserClient } from "@supabase/ssr";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SupabaseDatabase = any;

function getConfig(): { url: string; key: string; isValid: boolean } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  const hasUrl = url.length > 0;
  const hasKey = key.length > 0;
  const urlValid = url.includes("supabase.co") || url.includes("supabase.in");
  const keyValid = key.startsWith("eyJ");

  if (!hasUrl || !hasKey) {
    console.error("Supabase config missing in .env.local");
  } else if (!urlValid) {
    console.error("NEXT_PUBLIC_SUPABASE_URL should be https://your-project.supabase.co");
  } else if (!keyValid) {
    console.error("NEXT_PUBLIC_SUPABASE_ANON_KEY should start with 'eyJ' (JWT format)");
  }

  return {
    url: hasUrl ? url : "https://placeholder.supabase.co",
    key: hasKey ? key : "placeholder-key",
    isValid: hasUrl && hasKey && urlValid && keyValid,
  };
}

export function createClient() {
  const config = getConfig();
  return createBrowserClient<SupabaseDatabase>(config.url, config.key);
}

let client: ReturnType<typeof createClient> | null = null;

export function getClient() {
  if (!client) {
    client = createClient();
  }
  return client;
}

export function isSupabaseConfigured(): boolean {
  return getConfig().isValid;
}
