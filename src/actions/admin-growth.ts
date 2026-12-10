"use server";

import { getVerifiedAdmin } from "@/lib/admin/guard";
import { getServiceSupabase } from "@/lib/admin/service";
import { WEEKLY_TOP_GEMS } from "@/lib/game/leaderboard";

export interface IAdminAwardResult {
  success: boolean;
  message?: string;
  error?: string;
}

export interface IAdminAwardRow {
  period: string;
  rank: number;
  username: string;
  gems: number;
  ovk: number;
  awardedAt: string;
}

const GROWTH_MIGRATION = "Выполните supabase/growth-migration.sql";

function toList(raw: number[], fallback: readonly number[]): number[] {
  return Array.from({ length: 10 }, (_, i) => {
    const v = Number(raw[i] ?? fallback[i] ?? 0);
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  });
}

export async function adminAwardLeaderboard(input: { period: string; gems: number[]; ovk: number[] }): Promise<IAdminAwardResult> {
  if (!(await getVerifiedAdmin())) return { success: false, error: "Нет доступа" };
  const period = String(input.period ?? "").trim();
  if (!/^[a-zA-Z0-9_.:-]{3,40}$/.test(period)) {
    return { success: false, error: "Период: 3–40 символов, латиница, цифры, - _ . :" };
  }
  const { data, error } = await getServiceSupabase().rpc("award_leaderboard", {
    p_period: period,
    p_gems: toList(input.gems, WEEKLY_TOP_GEMS),
    p_ovk: toList(input.ovk, []),
  });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") return { success: false, error: GROWTH_MIGRATION };
    return { success: false, error: error.message || "Не удалось выдать призы" };
  }
  return { success: true, message: `Призы выданы: ${Number(data ?? 0)} игрокам` };
}

export async function adminListLeaderboardAwards(): Promise<{ rows: IAdminAwardRow[]; error?: string }> {
  if (!(await getVerifiedAdmin())) return { rows: [], error: "Нет доступа" };
  const { data, error } = await getServiceSupabase()
    .from("leaderboard_awards")
    .select("period_key, rank, gems, ovk, awarded_at, profiles(username)")
    .order("awarded_at", { ascending: false })
    .order("rank", { ascending: true })
    .limit(100);
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return { rows: [], error: GROWTH_MIGRATION };
    return { rows: [], error: error.message };
  }
  const rows = (data ?? []) as unknown as {
    period_key: string;
    rank: number;
    gems: number;
    ovk: number | string;
    awarded_at: string;
    profiles: { username: string | null } | { username: string | null }[] | null;
  }[];
  return {
    rows: rows.map((r) => {
      const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
      return {
        period: r.period_key,
        rank: Number(r.rank),
        username: p?.username || "—",
        gems: Number(r.gems),
        ovk: Number(r.ovk),
        awardedAt: r.awarded_at,
      };
    }),
  };
}
