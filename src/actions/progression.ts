"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { rpcErrorMessage } from "./rpc-errors";
import { formatOVK } from "@/lib/utils";
import { awardSeasonPoints, awardWeeklyLeaderboardIfDue } from "@/lib/donate/server";
import { SEASON_POINTS, passExpFor } from "@/lib/donate/catalog";
import { MISSIONS } from "@/lib/game/progression-data";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIGRATION_MESSAGE = "Прогрессия ещё не включена на сервере. Выполните supabase/progression-migration.sql";

export interface IBalanceOpResult {
  success: boolean;
  message: string;
  newBalance?: number;
  exp?: number;
  level?: number;
  upgradeLevel?: number;
  amount?: number;
  freedSlot?: number | null;
  passExp?: number;
}

export interface IProgressionSnapshot {
  periods: { daily: string; weekly: string; monthly: string; all: string };
  counters: { period: string; counter: string; value: number }[];
  claims: { key: string; period: string }[];
  metrics: Record<string, number>;
  exp: number;
  level: number;
}

export interface ILeaderboardRow {
  rank: number;
  username: string;
  level: number;
  exp: number;
  isMe: boolean;
}

type TRpcError = { code?: string; message?: string } | null;

function describe(error: TRpcError, fallback: string): string {
  if (error && (error.code === "PGRST202" || error.code === "42883" || error.code === "42P01" || error.code === "42703")) {
    return MIGRATION_MESSAGE;
  }
  return rpcErrorMessage(error, fallback);
}

async function authed() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

function firstRow<T>(data: unknown): T | undefined {
  return (Array.isArray(data) ? data[0] : data) as T | undefined;
}

type TUpgradeRow = { new_level: number; cost: number | string; new_balance: number | string; new_exp: number | string; player_level_after: number };
type TClaimRow = { new_balance: number | string; new_exp: number | string; new_level: number; reward_ovk: number | string; reward_exp: number };

async function runUpgrade(fn: "upgrade_user_miner" | "upgrade_user_generator", arg: string, id: string, label: string): Promise<IBalanceOpResult> {
  if (!UUID_RE.test(id)) return { success: false, message: "Некорректный предмет" };
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc(fn, { [arg]: id });
  if (error) return { success: false, message: describe(error, "Ошибка прокачки") };
  const row = firstRow<TUpgradeRow>(data);
  if (!row) return { success: false, message: "Ошибка прокачки" };
  revalidatePath("/office");
  return {
    success: true,
    message: `${label} прокачан до +${row.new_level} за ${formatOVK(Number(row.cost))} OVK`,
    newBalance: Number(row.new_balance),
    exp: Number(row.new_exp),
    level: Number(row.player_level_after),
    upgradeLevel: Number(row.new_level),
  };
}

export async function upgradeMinerLevel(userMinerId: string): Promise<IBalanceOpResult> {
  return runUpgrade("upgrade_user_miner", "p_user_miner_id", userMinerId, "Майнер");
}

export async function upgradeGeneratorLevel(userGeneratorId: string): Promise<IBalanceOpResult> {
  return runUpgrade("upgrade_user_generator", "p_user_generator_id", userGeneratorId, "Генератор");
}

export async function sellGenerator(userGeneratorId: string): Promise<IBalanceOpResult> {
  if (!UUID_RE.test(userGeneratorId)) return { success: false, message: "Некорректный генератор" };
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("sell_user_generator", { p_user_generator_id: userGeneratorId });
  if (error) return { success: false, message: describe(error, "Ошибка продажи генератора") };
  const row = firstRow<{ sold_amount: number | string; new_balance: number | string; generator_name: string | null; freed_slot: number | null }>(data);
  if (!row) return { success: false, message: "Ошибка продажи генератора" };
  revalidatePath("/office");
  revalidatePath("/shop");
  const amount = Number(row.sold_amount);
  return {
    success: true,
    message: `${row.generator_name ?? "Генератор"} продан за ${formatOVK(amount)} OVK`,
    newBalance: Number(row.new_balance),
    amount,
    freedSlot: row.freed_slot ?? null,
  };
}

async function runClaim(fn: string, args: Record<string, unknown>, label: string): Promise<IBalanceOpResult> {
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return { success: false, message: describe(error, "Не удалось получить награду") };
  const row = firstRow<TClaimRow>(data);
  if (!row) return { success: false, message: "Не удалось получить награду" };
  const ovk = Number(row.reward_ovk);
  const exp = Number(row.reward_exp);
  const parts = [ovk > 0 ? `+${formatOVK(ovk)} OVK` : "", exp > 0 ? `+${exp} EXP` : ""].filter(Boolean).join(" · ");
  return {
    success: true,
    message: `${label}: ${parts || "награда получена"}`,
    newBalance: Number(row.new_balance),
    exp: Number(row.new_exp),
    level: Number(row.new_level),
    amount: ovk,
  };
}

async function withPassExp(result: IBalanceOpResult, passExp: number): Promise<IBalanceOpResult> {
  if (!result.success || passExp <= 0) return result;
  const { user } = await authed();
  if (!user) return result;
  const awarded = await awardSeasonPoints(user.id, passExp);
  if (!awarded) return result;
  return { ...result, passExp, message: `${result.message} · +${passExp} Pass EXP` };
}

export async function claimMissionReward(key: string): Promise<IBalanceOpResult> {
  if (typeof key !== "string" || !/^[a-z0-9_]{1,40}$/.test(key)) return { success: false, message: "Некорректная миссия" };
  const mission = MISSIONS.find((m) => m.key === key);
  const result = await runClaim("claim_mission", { p_key: key }, "Миссия выполнена");
  return withPassExp(result, mission ? passExpFor(mission.cycle) : SEASON_POINTS.mission);
}

export async function claimAchievementReward(key: string, tier: number): Promise<IBalanceOpResult> {
  if (typeof key !== "string" || !/^[a-z0-9_]{1,40}$/.test(key) || !Number.isInteger(tier) || tier < 1 || tier > 20) {
    return { success: false, message: "Некорректное достижение" };
  }
  const result = await runClaim("claim_achievement", { p_key: key, p_tier: tier }, "Достижение");
  return withPassExp(result, passExpFor("achievement"));
}

export async function claimLevelReward(level: number): Promise<IBalanceOpResult> {
  if (!Number.isInteger(level) || level < 2 || level > 200) return { success: false, message: "Некорректный уровень" };
  return runClaim("claim_level_reward", { p_level: level }, `Награда за уровень ${level}`);
}

export async function getProgression(): Promise<{ data?: IProgressionSnapshot; error?: string }> {
  const { supabase, user } = await authed();
  if (!user) return { error: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("get_progression");
  if (error) return { error: describe(error, "Не удалось загрузить прогресс") };
  const raw = data as IProgressionSnapshot;
  return {
    data: {
      periods: raw.periods,
      counters: (raw.counters ?? []).map((c) => ({ ...c, value: Number(c.value) })),
      claims: raw.claims ?? [],
      metrics: Object.fromEntries(Object.entries(raw.metrics ?? {}).map(([k, v]) => [k, Number(v)])),
      exp: Number(raw.exp ?? 0),
      level: Number(raw.level ?? 1),
    },
  };
}

export async function getLeaderboard(): Promise<{ rows: ILeaderboardRow[]; error?: string }> {
  const { supabase, user } = await authed();
  if (!user) return { rows: [], error: "Необходимо войти в аккаунт" };
  await awardWeeklyLeaderboardIfDue();
  const { data, error } = await supabase.rpc("get_leaderboard", { p_limit: 20 });
  if (error) return { rows: [], error: describe(error, "Не удалось загрузить рейтинг") };
  return {
    rows: ((data ?? []) as { rank: number; username: string; player_level: number; exp: number | string; is_me: boolean }[]).map((r) => ({
      rank: Number(r.rank),
      username: r.username,
      level: Number(r.player_level),
      exp: Number(r.exp),
      isMe: Boolean(r.is_me),
    })),
  };
}
