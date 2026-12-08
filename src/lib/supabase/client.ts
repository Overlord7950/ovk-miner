import { createBrowserClient } from "@supabase/ssr";
import { ENV_FILE_HINT, readSupabasePublicEnv } from "./env";

const UNCONFIGURED_URL = "http://127.0.0.1:54321";
const UNCONFIGURED_KEY = "unconfigured";

let reported = false;

function getConfig() {
  const env = readSupabasePublicEnv();
  if (!env.isValid && !reported) {
    reported = true;
    console.error(`[Supabase] ${env.problems.join(" ")} ${ENV_FILE_HINT}`);
  }
  return env;
}

export function createClient() {
  const config = getConfig();
  return createBrowserClient(
    config.isValid ? config.url : UNCONFIGURED_URL,
    config.isValid ? config.key : UNCONFIGURED_KEY
  );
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

export function getSupabaseConfigProblems(): string[] {
  return getConfig().problems;
}
