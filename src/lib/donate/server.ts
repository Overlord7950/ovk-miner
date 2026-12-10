import { getServiceSupabase } from "@/lib/admin/service";
import { readSupabaseServiceEnv } from "@/lib/supabase/env";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export async function awardSeasonPoints(userId: string, points: number): Promise<boolean> {
  if (!readSupabaseServiceEnv().isValid || points <= 0) return false;
  try {
    const { data, error } = await getServiceSupabase().rpc("add_season_points", { p_user: userId, p_points: Math.floor(points) });
    if (error) {
      if (error.code !== "PGRST202" && error.code !== "42883" && error.code !== "42P01") {
        console.error("SEASON_POINTS_ERROR:", error.code, error.message);
      }
      return false;
    }
    return Number(data ?? 0) > 0;
  } catch (err) {
    console.error("SEASON_POINTS_EXCEPTION:", err instanceof Error ? err.message : String(err));
    return false;
  }
}

export interface IVipClaimBonus {
  bonusOvk: number;
  bonusExp: number;
  newBalance?: number;
  exp?: number;
  level?: number;
}

export async function applyVipClaimBonus(userId: string, amount: number, exp: number): Promise<IVipClaimBonus> {
  const none = { bonusOvk: 0, bonusExp: 0 };
  if (!readSupabaseServiceEnv().isValid || !(amount > 0)) return none;
  try {
    const { data, error } = await getServiceSupabase().rpc("apply_vip_claim_bonus", {
      p_user: userId,
      p_amount: amount,
      p_exp: Math.max(0, Math.floor(exp)),
    });
    if (error || !data) return none;
    const row = data as { bonus_ovk?: number | string; bonus_exp?: number; new_balance?: number | string | null; new_exp?: number | string | null; new_level?: number | null };
    const bonusOvk = Number(row.bonus_ovk ?? 0);
    if (!(bonusOvk > 0)) return none;
    return {
      bonusOvk,
      bonusExp: Number(row.bonus_exp ?? 0),
      newBalance: row.new_balance != null ? Number(row.new_balance) : undefined,
      exp: row.new_exp != null ? Number(row.new_exp) : undefined,
      level: row.new_level != null ? Number(row.new_level) : undefined,
    };
  } catch {
    return none;
  }
}

export async function awardWeeklyLeaderboardIfDue(): Promise<number> {
  if (!readSupabaseServiceEnv().isValid) return 0;
  try {
    const { data, error } = await getServiceSupabase().rpc("award_weekly_leaderboard_if_due");
    if (error) {
      if (error.code !== "PGRST202" && error.code !== "42883" && error.code !== "42P01") {
        console.error("LEADERBOARD_AWARD_ERROR:", error.code, error.message);
      }
      return 0;
    }
    return Number(data ?? 0);
  } catch (err) {
    console.error("LEADERBOARD_AWARD_EXCEPTION:", err instanceof Error ? err.message : String(err));
    return 0;
  }
}
