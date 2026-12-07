import { getServiceSupabase } from "@/lib/admin/service";

export type TTrackedEvent = "buy_miner" | "buy_generator" | "merge" | "sell";

export async function trackPlayerEvent(userId: string, event: TTrackedEvent, amount = 1, exp = 0): Promise<void> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) return;
  try {
    const supabase = getServiceSupabase();
    const { error } = await supabase.rpc("track_player_event", {
      p_user: userId,
      p_event: event,
      p_amount: amount,
      p_exp: Math.max(0, Math.floor(exp)),
    });
    if (error && error.code !== "PGRST202" && error.code !== "42883") {
      console.error("TRACK_EVENT_ERROR:", { event, code: error.code, message: error.message });
    }
  } catch (err) {
    console.error("TRACK_EVENT_EXCEPTION:", err instanceof Error ? err.message : String(err));
  }
}
