"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { rpcErrorMessage } from "./rpc-errors";
import { applyVipClaimBonus, awardSeasonPoints } from "@/lib/donate/server";
import { SEASON_POINTS } from "@/lib/donate/catalog";

const MIGRATION_HINT = "Выполните supabase/economy-hardening-migration.sql";

function isMissing(error: { code?: string } | null): boolean {
  return Boolean(error && (error.code === "PGRST202" || error.code === "42883" || error.code === "42703"));
}

async function authed() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export interface IMinerBufferRow {
  userMinerId: string;
  powered: boolean;
  rate: number;
  cap: number;
  amount: number;
  expFull: number;
  lastReleaseAt: string | null;
}

export interface IOfficeState {
  pool: number;
  miners: IMinerBufferRow[] | null;
  amount: number;
  rate: number;
  cap: number;
  balance: number;
  boostUntil: string | null;
  boostReadyAt: string | null;
  lastClaimAt: string | null;
  serverNow: string;
}

export interface IClaimBufferResult {
  success: boolean;
  message: string;
  amount?: number;
  newBalance?: number;
  expGained?: number;
  exp?: number;
  level?: number;
  partsGained?: number;
  releasedCount?: number;
}

export interface IBoostResult {
  success: boolean;
  message: string;
  boostUntil?: string;
  boostReadyAt?: string;
  serverNow?: string;
}

function first<T>(data: unknown): T | undefined {
  return (Array.isArray(data) ? data[0] : data) as T | undefined;
}

export async function getOfficeState(): Promise<{ data?: IOfficeState; error?: string }> {
  const { supabase, user } = await authed();
  if (!user) return { error: "Необходимо войти в аккаунт" };
  const [office, minerRes, poolRes] = await Promise.all([
    supabase.rpc("get_office_state"),
    supabase.rpc("get_miner_buffers"),
    supabase.from("profiles").select("buffer_ovk").eq("id", user.id).maybeSingle(),
  ]);
  const { data, error } = office;
  if (error) return { error: isMissing(error) ? MIGRATION_HINT : rpcErrorMessage(error, "Не удалось получить состояние офиса") };
  const row = first<{
    amount: number | string;
    rate: number | string;
    cap: number | string;
    balance: number | string;
    boost_until: string | null;
    boost_ready_at: string | null;
    last_claim_at: string | null;
    server_now: string;
  }>(data);
  if (!row) return { error: "Профиль не найден" };
  const minerRows = minerRes.error
    ? null
    : ((minerRes.data ?? []) as Array<{
        user_miner_id: string;
        powered: boolean;
        rate: number | string;
        cap: number | string;
        amount: number | string;
        exp_full: number | string;
        last_release_at: string | null;
      }>).map((m) => ({
        userMinerId: m.user_miner_id,
        powered: Boolean(m.powered),
        rate: Number(m.rate) || 0,
        cap: Number(m.cap) || 0,
        amount: Math.max(0, Number(m.amount) || 0),
        expFull: Number(m.exp_full) || 0,
        lastReleaseAt: m.last_release_at,
      }));
  const pool = minerRows && !poolRes.error ? Math.max(0, Number(poolRes.data?.buffer_ovk) || 0) : 0;
  return {
    data: {
      pool,
      miners: minerRows,
      amount: Number(row.amount) || 0,
      rate: Number(row.rate) || 0,
      cap: Number(row.cap) || 0,
      balance: Number(row.balance) || 0,
      boostUntil: row.boost_until,
      boostReadyAt: row.boost_ready_at,
      lastClaimAt: row.last_claim_at,
      serverNow: row.server_now,
    },
  };
}

export async function claimBuffer(): Promise<IClaimBufferResult> {
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("claim_buffer");
  if (error) {
    return { success: false, message: isMissing(error) ? MIGRATION_HINT : rpcErrorMessage(error, "Не удалось собрать OVK") };
  }
  const row = first<{ amount: number | string; new_balance: number | string; exp_gained: number; new_exp: number | string; new_level: number; parts_gained?: number; released_count?: number }>(data);
  if (!row) return { success: false, message: "Не удалось собрать OVK" };
  const vip = await applyVipClaimBonus(user.id, Number(row.amount), Number(row.exp_gained) || 0);
  await awardSeasonPoints(user.id, SEASON_POINTS.claimBuffer);
  revalidatePath("/office");
  return {
    success: true,
    message: vip.bonusOvk > 0 ? `OVK собран · VIP +${vip.bonusOvk.toFixed(2)}` : "OVK собран",
    amount: Number(row.amount) + vip.bonusOvk,
    newBalance: vip.newBalance ?? Number(row.new_balance),
    expGained: (Number(row.exp_gained) || 0) + vip.bonusExp,
    exp: vip.exp ?? Number(row.new_exp),
    level: vip.level ?? Number(row.new_level),
    partsGained: Number(row.parts_gained) || 0,
    releasedCount: Number(row.released_count) || 0,
  };
}

export async function releaseMinerBuffer(userMinerId: string): Promise<IClaimBufferResult> {
  if (typeof userMinerId !== "string" || !/^[0-9a-f-]{36}$/i.test(userMinerId)) {
    return { success: false, message: "Некорректный майнер" };
  }
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("release_miner", { p_user_miner_id: userMinerId });
  if (error) {
    return { success: false, message: isMissing(error) ? MIGRATION_HINT : rpcErrorMessage(error, "Не удалось освободить буфер майнера") };
  }
  const row = first<{ amount: number | string; new_balance: number | string; exp_gained: number; new_exp: number | string; new_level: number; parts_gained?: number; released_count?: number }>(data);
  if (!row) return { success: false, message: "Майнер не найден или не принадлежит вам" };
  revalidatePath("/office");
  return {
    success: true,
    message: "Буфер майнера освобождён",
    amount: Number(row.amount),
    newBalance: Number(row.new_balance),
    expGained: Number(row.exp_gained) || 0,
    exp: Number(row.new_exp),
    level: Number(row.new_level),
    partsGained: Number(row.parts_gained) || 0,
    releasedCount: Number(row.released_count) || 0,
  };
}

export async function activateBoost(): Promise<IBoostResult> {
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("activate_boost");
  if (error) {
    return { success: false, message: isMissing(error) ? MIGRATION_HINT : rpcErrorMessage(error, "Не удалось включить буст") };
  }
  const row = first<{ boost_until: string; boost_ready_at: string }>(data);
  if (!row) return { success: false, message: "Не удалось включить буст" };
  return {
    success: true,
    message: "Буст добычи активирован!",
    boostUntil: row.boost_until,
    boostReadyAt: row.boost_ready_at,
    serverNow: new Date().toISOString(),
  };
}

export async function releaseFullMiners(): Promise<IClaimBufferResult> {
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("release_full_miners");
  if (error) {
    return {
      success: false,
      message: isMissing(error) ? "Выполните supabase/office-systems-migration.sql" : rpcErrorMessage(error, "Не удалось собрать заполненные буферы"),
    };
  }
  const row = first<{ amount: number | string; new_balance: number | string; exp_gained: number; new_exp: number | string; new_level: number; parts_gained?: number; released_count?: number }>(data);
  if (!row) return { success: false, message: "Не удалось собрать заполненные буферы" };
  revalidatePath("/office");
  return {
    success: true,
    message: "Заполненные буферы освобождены",
    amount: Number(row.amount),
    newBalance: Number(row.new_balance),
    expGained: Number(row.exp_gained) || 0,
    exp: Number(row.new_exp),
    level: Number(row.new_level),
    partsGained: Number(row.parts_gained) || 0,
    releasedCount: Number(row.released_count) || 0,
  };
}
