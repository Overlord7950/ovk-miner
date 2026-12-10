"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { firstRow, rpcErrorMessage } from "./rpc-errors";
import { formatOVK } from "@/lib/utils";
import { isPoolMode, POOL_MODE_INFO, type IOfficeSystems, type TPoolMode } from "@/lib/game/systems";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SYSTEMS_HINT = "Выполните supabase/office-systems-migration.sql в Supabase SQL Editor";

type TRpcError = { code?: string; message?: string } | null;

function describe(error: TRpcError, fallback: string): string {
  if (error && ["PGRST202", "42883", "42703", "PGRST204"].includes(error.code ?? "")) return SYSTEMS_HINT;
  return rpcErrorMessage(error, fallback);
}

async function authed() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

const num = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export interface ISystemsResult {
  success: boolean;
  message: string;
  newBalance?: number;
  parts?: number;
  exp?: number;
  level?: number;
  upgradeLevel?: number;
  placed?: number;
  removed?: number;
  poolMode?: TPoolMode;
  poolModeAt?: string;
  coolingLevel?: number;
  prestigeLevel?: number;
}

export interface IPlayerCard {
  rank: number;
  username: string;
  level: number;
  exp: number;
  prestige: number;
  minersTotal: number;
  minersPlaced: number;
  bestMinerId: number | null;
  bestMinerName: string | null;
  bestMinerRarity: string | null;
  rate: number;
  rooms: number;
  joinedAt: string | null;
  isMe: boolean;
  currentRoom: number;
  powerWatts: number;
  vipUntil: string | null;
  awards: number;
}

export async function getOfficeSystems(): Promise<{ data?: IOfficeSystems; error?: string }> {
  const { supabase, user } = await authed();
  if (!user) return { error: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("get_office_systems");
  if (error) return { error: describe(error, "Не удалось загрузить системы офиса") };
  const row = firstRow<Record<string, unknown>>(data);
  if (!row) return { error: "Профиль не найден" };
  const mode = isPoolMode(row.pool_mode) ? row.pool_mode : "ovk";
  return {
    data: {
      temp: num(row.temp, 30),
      heatMult: num(row.heat_mult, 1),
      rackBonus: num(row.rack_bonus),
      poolMode: mode,
      poolModeAt: (row.pool_mode_at as string | null) ?? null,
      parts: Math.max(0, num(row.parts)),
      prestigeLevel: Math.max(0, num(row.prestige_level)),
      prestigeMult: num(row.prestige_mult, 1),
      coolingLevel: Math.max(0, num(row.cooling_level)),
      servicedAt: (row.serviced_at as string | null) ?? null,
      systemMult: num(row.system_mult, 1),
      serviceCost: num(row.service_cost, 0.5),
      coolerCost: row.cooler_cost === null || row.cooler_cost === undefined ? null : num(row.cooler_cost),
      prestigeRequired: num(row.prestige_required, 100),
      ready: true,
    },
  };
}

export async function setPoolMode(mode: string): Promise<ISystemsResult> {
  if (!isPoolMode(mode)) return { success: false, message: "Неизвестный режим пула" };
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("set_pool_mode", { p_mode: mode });
  if (error) return { success: false, message: describe(error, "Не удалось сменить режим") };
  const row = firstRow<{ pool_mode: string; pool_mode_at: string }>(data);
  if (!row) return { success: false, message: "Неизвестный режим пула" };
  revalidatePath("/office");
  return {
    success: true,
    message: `Режим пула: ${POOL_MODE_INFO[mode].label}`,
    poolMode: mode,
    poolModeAt: row?.pool_mode_at,
  };
}

export async function serviceOffice(useParts: boolean): Promise<ISystemsResult> {
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("service_office", { p_use_parts: Boolean(useParts) });
  if (error) return { success: false, message: describe(error, "Не удалось провести обслуживание") };
  const row = firstRow<{ new_balance: number | string; new_parts: number | string; cost_ovk: number | string; cost_parts: number }>(data);
  if (!row) return { success: false, message: "Не удалось провести обслуживание" };
  revalidatePath("/office");
  const cost = num(row.cost_parts) > 0 ? `${row.cost_parts} дет.` : `${formatOVK(num(row.cost_ovk))} OVK`;
  return {
    success: true,
    message: `Офис обслужен (${cost}) — пыль убрана, температура снижена`,
    newBalance: num(row.new_balance),
    parts: num(row.new_parts),
  };
}

export async function buyCooler(): Promise<ISystemsResult> {
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("buy_cooler");
  if (error) return { success: false, message: describe(error, "Не удалось купить кулер") };
  const row = firstRow<{ new_balance: number | string; cooling_level: number; cost: number | string }>(data);
  if (!row) return { success: false, message: "Не удалось купить кулер" };
  revalidatePath("/office");
  return {
    success: true,
    message: `Охлаждение улучшено до ур. ${row.cooling_level}`,
    newBalance: num(row.new_balance),
    coolingLevel: num(row.cooling_level),
  };
}

export async function disassembleMiners(ids: string[]): Promise<ISystemsResult> {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 50 || !ids.every((id) => typeof id === "string" && UUID_RE.test(id))) {
    return { success: false, message: "Выберите от 1 до 50 майнеров" };
  }
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("disassemble_miners", { p_ids: Array.from(new Set(ids)) });
  if (error) return { success: false, message: describe(error, "Не удалось разобрать майнеры") };
  const row = firstRow<{ parts_gained: number; new_parts: number | string; removed: number }>(data);
  if (!row) return { success: false, message: "Разбирать можно только свои майнеры из инвентаря" };
  revalidatePath("/office");
  return {
    success: true,
    message: `Разобрано ${row.removed} шт. → +${row.parts_gained} деталей`,
    parts: num(row.new_parts),
    removed: num(row.removed),
  };
}

export async function upgradeMinerWithParts(userMinerId: string): Promise<ISystemsResult> {
  if (typeof userMinerId !== "string" || !UUID_RE.test(userMinerId)) return { success: false, message: "Некорректный майнер" };
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("upgrade_miner_with_parts", { p_user_miner_id: userMinerId });
  if (error) return { success: false, message: describe(error, "Не удалось улучшить майнер") };
  const row = firstRow<{ new_level: number; cost_parts: number; new_parts: number | string; new_exp: number | string; player_level_after: number }>(data);
  if (!row) return { success: false, message: "Майнер не найден или не принадлежит вам" };
  revalidatePath("/office");
  return {
    success: true,
    message: `Улучшено до +${row.new_level} за ${row.cost_parts} деталей`,
    upgradeLevel: num(row.new_level),
    parts: num(row.new_parts),
    exp: num(row.new_exp),
    level: num(row.player_level_after, 1),
  };
}

export async function autoFillSlots(): Promise<ISystemsResult> {
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("auto_fill_slots");
  if (error) return { success: false, message: describe(error, "Не удалось заполнить слоты") };
  const row = firstRow<{ placed: number }>(data);
  const placed = num(row?.placed);
  revalidatePath("/office");
  return {
    success: true,
    message: placed > 0 ? `Установлено майнеров: ${placed}` : "Нет свободных слотов или майнеров в инвентаре",
    placed,
  };
}

export async function prestigeMigrate(): Promise<ISystemsResult> {
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("prestige_migrate");
  if (error) return { success: false, message: describe(error, "Миграция дата-центра не удалась") };
  const row = firstRow<{ prestige_level: number; prestige_mult: number | string; new_balance: number | string }>(data);
  if (!row) return { success: false, message: "Миграция дата-центра не удалась" };
  revalidatePath("/office");
  return {
    success: true,
    message: `Дата-центр мигрирован! Престиж ${row.prestige_level}: ×${num(row.prestige_mult, 1).toFixed(1)} к добыче навсегда`,
    prestigeLevel: num(row.prestige_level),
    newBalance: num(row.new_balance, 1),
  };
}

export async function getPlayerCard(rank: number): Promise<{ data?: IPlayerCard; error?: string }> {
  if (!Number.isInteger(rank) || rank < 1 || rank > 100000) return { error: "Некорректная позиция" };
  const { supabase, user } = await authed();
  if (!user) return { error: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("get_player_card", { p_rank: rank });
  if (error) return { error: describe(error, "Не удалось загрузить карточку игрока") };
  const row = firstRow<Record<string, unknown>>(data);
  if (!row) return { error: "Игрок не найден" };
  return {
    data: {
      rank: num(row.rank),
      username: String(row.username ?? "Майнер"),
      level: num(row.player_level, 1),
      exp: num(row.exp),
      prestige: num(row.prestige_level),
      minersTotal: num(row.miners_total),
      minersPlaced: num(row.miners_placed),
      bestMinerId: row.best_miner_id === null || row.best_miner_id === undefined ? null : num(row.best_miner_id),
      bestMinerName: (row.best_miner_name as string | null) ?? null,
      bestMinerRarity: (row.best_miner_rarity as string | null) ?? null,
      rate: num(row.rate),
      rooms: num(row.rooms, 1),
      joinedAt: (row.joined_at as string | null) ?? null,
      isMe: Boolean(row.is_me),
      currentRoom: num(row.current_room, 1),
      powerWatts: num(row.power_watts, 0),
      vipUntil: (row.vip_until as string | null | undefined) ?? null,
      awards: num(row.awards, 0),
    },
  };
}
