"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/admin/session";
import { getServiceSupabase } from "@/lib/admin/service";
import {
  CATALOG_FIELDS,
  CATALOG_TABLES,
  PROTECTED_SETTING_KEYS,
  isCatalogKind,
  isUuid,
  validateCatalogId,
  validateCatalogPatch,
  validateGrant,
  validateProgress,
  validateSettingKey,
  validateSettingValue,
  getCatalogDeletePolicy,
  type ICatalogDeletePolicy,
  type TCatalogKind,
} from "@/lib/admin/tools";

export interface IAdminToolResult {
  success: boolean;
  error?: string;
  message?: string;
}

export interface IGameSettingRow {
  key: string;
  value: string;
  updated_at: string | null;
}

export interface ICatalogEditRow {
  id: string;
  values: Record<string, string | number>;
  active: boolean;
  starter: boolean;
}

export interface ICatalogUsage {
  kind: TCatalogKind;
  id: string;
  name: string;
  active: boolean;
  players: number;
  items: number;
  placed: number;
  price: number;
  policy: ICatalogDeletePolicy;
}

const ECONOMY_HINT = "Выполните supabase/economy-hardening-migration.sql в Supabase SQL Editor";

function dbError(error: { code?: string; message?: string } | null, fallback: string): string {
  if (!error) return fallback;
  if (error.code === "42P01" || error.code === "PGRST205") return "Таблица не найдена — выполните миграции из README";
  if (error.code === "42883" || error.code === "PGRST202") return `Нет нужной функции. ${ECONOMY_HINT}`;
  if (error.code === "42703" || error.code === "PGRST204") return "Нет нужной колонки — выполните миграции из README";
  if (error.code === "23514") return "Значение не прошло проверку БД (CHECK)";
  if (error.code === "42501") return "Нет прав на запись. Проверьте SUPABASE_SERVICE_ROLE_KEY";
  if (error.code === "P0001" && error.message) return error.message;
  return `${fallback} (${error.code ?? "?"})`;
}

function revalidateGame() {
  revalidatePath("/shop");
  revalidatePath("/office");
  revalidatePath("/admin");
}

export async function getGameSettings(): Promise<{ rows: IGameSettingRow[]; error?: string } | null> {
  const session = await getAdminSession();
  if (!session) return null;
  const supabase = getServiceSupabase();
  let { data, error } = await supabase.from("game_settings").select("key, value, updated_at").order("key");
  if (error && (error.code === "42703" || error.code === "PGRST204")) {
    const plain = await supabase.from("game_settings").select("key, value").order("key");
    data = (plain.data ?? []).map((r: { key: string; value: string }) => ({ ...r, updated_at: null }));
    error = plain.error;
  }
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить game_settings") };
  return {
    rows: (data ?? []).map((r: { key: string; value: string; updated_at: string | null }) => ({
      key: r.key,
      value: r.value,
      updated_at: r.updated_at,
    })),
  };
}

export async function saveGameSetting(rawKey: string, rawValue: string): Promise<IAdminToolResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Нет доступа" };
  const key = validateSettingKey(rawKey);
  if (!key.ok) return { success: false, error: key.error };
  const value = validateSettingValue(key.value, rawValue);
  if (!value.ok) return { success: false, error: value.error };
  const supabase = getServiceSupabase();
  let { error } = await supabase
    .from("game_settings")
    .upsert({ key: key.value, value: value.value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error && (error.code === "42703" || error.code === "PGRST204")) {
    ({ error } = await supabase.from("game_settings").upsert({ key: key.value, value: value.value }, { onConflict: "key" }));
  }
  if (error) return { success: false, error: dbError(error, "Не удалось сохранить настройку") };
  revalidateGame();
  return { success: true, message: `Настройка ${key.value} сохранена` };
}

export async function deleteGameSetting(rawKey: string): Promise<IAdminToolResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Нет доступа" };
  const key = validateSettingKey(rawKey);
  if (!key.ok) return { success: false, error: key.error };
  if (PROTECTED_SETTING_KEYS.includes(key.value)) return { success: false, error: "Эту настройку нельзя удалить" };
  const supabase = getServiceSupabase();
  const { error } = await supabase.from("game_settings").delete().eq("key", key.value);
  if (error) return { success: false, error: dbError(error, "Не удалось удалить настройку") };
  revalidateGame();
  return { success: true, message: `Настройка ${key.value} удалена` };
}

export async function listCatalogForEdit(
  kind: TCatalogKind,
  search: string
): Promise<{ rows: ICatalogEditRow[]; error?: string } | null> {
  const session = await getAdminSession();
  if (!session) return null;
  if (!isCatalogKind(kind)) return { rows: [], error: "Неизвестный каталог" };
  const spec = CATALOG_TABLES[kind];
  const baseColumns = [spec.idColumn, ...CATALOG_FIELDS[kind].map((f) => f.key)].join(", ");
  const supabase = getServiceSupabase();
  const term = String(search ?? "").trim().slice(0, 48);
  const run = (columns: string) => {
    let query = supabase.from(spec.table).select(columns).order(spec.idColumn, { ascending: true }).limit(60);
    if (term) {
      const asId = Number(term);
      if (spec.numericId && Number.isInteger(asId) && asId > 0) query = query.gte(spec.idColumn, asId);
      else query = query.ilike("name", `%${term.replace(/[%_\\]/g, "")}%`);
    }
    return query;
  };
  const extra = kind === "generators" ? ", is_active, is_starter" : ", is_active";
  const full = await run(baseColumns + extra);
  const { data, error } = full.error ? await run(baseColumns) : full;
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить каталог") };
  const rows = ((data ?? []) as unknown as Array<Record<string, unknown>>).map((r) => {
    const values: Record<string, string | number> = {};
    for (const f of CATALOG_FIELDS[kind]) {
      const v = r[f.key];
      values[f.key] = f.type === "text" ? String(v ?? "") : Number(v ?? 0);
    }
    return { id: String(r[spec.idColumn]), values, active: r.is_active !== false, starter: r.is_starter === true };
  });
  return { rows };
}

export async function updateCatalogItem(
  kind: TCatalogKind,
  rawId: string,
  patch: Record<string, unknown>
): Promise<IAdminToolResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Нет доступа" };
  if (!isCatalogKind(kind)) return { success: false, error: "Неизвестный каталог" };
  const id = validateCatalogId(kind, rawId);
  if (!id.ok) return { success: false, error: id.error };
  const values = validateCatalogPatch(kind, patch);
  if (!values.ok) return { success: false, error: values.error };
  const spec = CATALOG_TABLES[kind];
  const supabase = getServiceSupabase();
  const { data, error } = await supabase
    .from(spec.table)
    .update(values.value)
    .eq(spec.idColumn, id.value)
    .select(spec.idColumn);
  if (error) return { success: false, error: dbError(error, "Не удалось обновить запись") };
  if (!data || data.length === 0) return { success: false, error: "Запись не найдена" };
  revalidateGame();
  return { success: true, message: "Запись обновлена" };
}

export async function adminSetProgress(playerId: string, level: number, exp: number): Promise<IAdminToolResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Нет доступа" };
  if (!isUuid(playerId)) return { success: false, error: "Некорректный игрок" };
  const progress = validateProgress(level, exp);
  if (!progress.ok) return { success: false, error: progress.error };
  const supabase = getServiceSupabase();
  const { error } = await supabase.rpc("admin_set_progress", {
    p_user: playerId,
    p_level: progress.value.level,
    p_exp: progress.value.exp,
  });
  if (error) return { success: false, error: dbError(error, "Не удалось изменить прогресс") };
  revalidatePath("/admin");
  return { success: true, message: `Уровень ${progress.value.level}, EXP ${progress.value.exp}` };
}

export async function adminResetBuffers(playerId: string, credit: boolean): Promise<IAdminToolResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Нет доступа" };
  if (!isUuid(playerId)) return { success: false, error: "Некорректный игрок" };
  const supabase = getServiceSupabase();
  const { data, error } = await supabase.rpc("admin_reset_buffers", { p_user: playerId, p_credit: credit === true });
  if (error) return { success: false, error: dbError(error, "Не удалось сбросить буферы") };
  const row = (Array.isArray(data) ? data[0] : data) as { amount?: number | string } | null;
  const amount = Number(row?.amount ?? 0);
  revalidatePath("/admin");
  return {
    success: true,
    message: credit ? `Буферы сброшены, на баланс зачислено ${amount} OVK` : `Буферы обнулены (${amount} OVK списано)`,
  };
}

export async function adminGrantMiner(playerId: string, minerId: number, count: number): Promise<IAdminToolResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Нет доступа" };
  if (!isUuid(playerId)) return { success: false, error: "Некорректный игрок" };
  const grant = validateGrant(minerId, count);
  if (!grant.ok) return { success: false, error: grant.error };
  const supabase = getServiceSupabase();
  const { error } = await supabase.rpc("admin_grant_miner", {
    p_user: playerId,
    p_miner_id: grant.value.minerId,
    p_count: grant.value.count,
  });
  if (error) return { success: false, error: dbError(error, "Не удалось выдать майнер") };
  revalidatePath("/admin");
  return { success: true, message: `Выдано майнеров #${grant.value.minerId}: ${grant.value.count}` };
}

export interface ISecurityEventRow {
  id: number;
  userId: string | null;
  kind: string;
  detail: string;
  createdAt: string;
}

export async function adminSetSystems(
  playerId: string,
  parts: number | null,
  prestige: number | null,
  cooling: number | null
): Promise<IAdminToolResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Нет доступа" };
  if (!isUuid(playerId)) return { success: false, error: "Некорректный игрок" };
  const intOrNull = (v: number | null, min: number, max: number, label: string): { ok: true; value: number | null } | { ok: false; error: string } => {
    if (v === null) return { ok: true, value: null };
    if (!Number.isInteger(v) || v < min || v > max) return { ok: false, error: `${label}: целое ${min}–${max}` };
    return { ok: true, value: v };
  };
  const p = intOrNull(parts, 0, 1_000_000_000, "Детали");
  if (!p.ok) return { success: false, error: p.error };
  const pr = intOrNull(prestige, 0, 10, "Престиж");
  if (!pr.ok) return { success: false, error: pr.error };
  const c = intOrNull(cooling, 0, 5, "Охлаждение");
  if (!c.ok) return { success: false, error: c.error };
  const supabase = getServiceSupabase();
  const { error } = await supabase.rpc("admin_set_systems", {
    p_user: playerId,
    p_parts: p.value,
    p_prestige: pr.value,
    p_cooling: c.value,
  });
  if (error) return { success: false, error: dbError(error, "Не удалось изменить системы игрока") };
  revalidatePath("/admin");
  return { success: true, message: "Детали / престиж / охлаждение обновлены" };
}

export async function adminListSecurityEvents(limit = 50): Promise<{ rows: ISecurityEventRow[]; error?: string } | null> {
  const session = await getAdminSession();
  if (!session) return null;
  const supabase = getServiceSupabase();
  const { data, error } = await supabase
    .from("security_events")
    .select("id, user_id, kind, detail, created_at")
    .order("created_at", { ascending: false })
    .limit(Math.min(200, Math.max(1, Math.floor(limit))));
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить журнал безопасности") };
  return {
    rows: (data ?? []).map((r: { id: number; user_id: string | null; kind: string; detail: unknown; created_at: string }) => ({
      id: Number(r.id),
      userId: r.user_id,
      kind: r.kind,
      detail: JSON.stringify(r.detail ?? {}),
      createdAt: r.created_at,
    })),
  };
}

function rowName(row: Record<string, unknown> | null): string {
  return row && typeof row.name === "string" ? row.name : "";
}

export async function getCatalogUsage(kind: TCatalogKind, rawId: string): Promise<{ data?: ICatalogUsage; error?: string }> {
  const session = await getAdminSession();
  if (!session) return { error: "Нет доступа" };
  if (!isCatalogKind(kind)) return { error: "Неизвестный каталог" };
  const id = validateCatalogId(kind, rawId);
  if (!id.ok) return { error: id.error };
  const spec = CATALOG_TABLES[kind];
  const supabase = getServiceSupabase();
  const { data: item, error: itemError } = await supabase.from(spec.table).select("*").eq(spec.idColumn, id.value).maybeSingle();
  if (itemError) return { error: dbError(itemError, "Не удалось загрузить позицию") };
  if (!item) return { error: "Запись не найдена" };
  const row = item as Record<string, unknown>;
  const { data, error } = await supabase.rpc("admin_catalog_usage", { p_kind: kind, p_id: String(id.value) });
  if (error) {
    return {
      error:
        error.code === "42883" || error.code === "PGRST202"
          ? "Нет функции admin_catalog_usage — выполните supabase/catalog-delete-migration.sql"
          : dbError(error, "Не удалось проверить использование"),
    };
  }
  const usage = (Array.isArray(data) ? data[0] : data) as { players?: number; items?: number; placed?: number } | null;
  return {
    data: {
      kind,
      id: String(id.value),
      name: rowName(row),
      active: row.is_active !== false,
      players: Number(usage?.players ?? 0),
      items: Number(usage?.items ?? 0),
      placed: Number(usage?.placed ?? 0),
      price: Number(row.price_ovk ?? 0),
      policy: getCatalogDeletePolicy(kind, id.value, row.is_starter === true),
    },
  };
}

export async function adminSetCatalogActive(kind: TCatalogKind, rawId: string, active: boolean): Promise<IAdminToolResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Нет доступа" };
  if (!isCatalogKind(kind)) return { success: false, error: "Неизвестный каталог" };
  const id = validateCatalogId(kind, rawId);
  if (!id.ok) return { success: false, error: id.error };
  if (typeof active !== "boolean") return { success: false, error: "Некорректное значение" };
  const spec = CATALOG_TABLES[kind];
  const supabase = getServiceSupabase();
  if (!active) {
    const { data: item } = await supabase.from(spec.table).select("*").eq(spec.idColumn, id.value).maybeSingle();
    const policy = getCatalogDeletePolicy(kind, id.value, (item as Record<string, unknown> | null)?.is_starter === true);
    if (!policy.canHide) return { success: false, error: policy.reason ?? "Эту позицию нельзя скрыть" };
  }
  const { data, error } = await supabase
    .from(spec.table)
    .update({ is_active: active })
    .eq(spec.idColumn, id.value)
    .select(spec.idColumn);
  if (error) {
    return {
      success: false,
      error: error.code === "42703" || error.code === "PGRST204"
        ? "Нет колонки is_active — выполните supabase/catalog-delete-migration.sql"
        : dbError(error, "Не удалось изменить видимость"),
    };
  }
  if (!data || data.length === 0) return { success: false, error: "Запись не найдена" };
  revalidateGame();
  return { success: true, message: active ? `#${id.value} снова в продаже` : `#${id.value} снят с продажи — у игроков остаётся и работает` };
}

export async function adminDeleteCatalogItem(kind: TCatalogKind, rawId: string, force: boolean): Promise<IAdminToolResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Нет доступа" };
  if (!isCatalogKind(kind)) return { success: false, error: "Неизвестный каталог" };
  const id = validateCatalogId(kind, rawId);
  if (!id.ok) return { success: false, error: id.error };
  const supabase = getServiceSupabase();
  const spec = CATALOG_TABLES[kind];
  const { data: item } = await supabase.from(spec.table).select("*").eq(spec.idColumn, id.value).maybeSingle();
  if (!item) return { success: false, error: "Запись не найдена" };
  const policy = getCatalogDeletePolicy(kind, id.value, (item as Record<string, unknown>).is_starter === true);
  if (!policy.canDelete) return { success: false, error: policy.reason ?? "Эту позицию нельзя удалить" };
  const { data, error } = await supabase.rpc("admin_delete_catalog_item", {
    p_kind: kind,
    p_id: String(id.value),
    p_force: force === true,
  });
  if (error) {
    return {
      success: false,
      error:
        error.code === "42883" || error.code === "PGRST202"
          ? "Нет функции admin_delete_catalog_item — выполните supabase/catalog-delete-migration.sql"
          : error.code === "23503"
          ? "На позицию ссылаются другие данные — снимите её с продажи"
          : dbError(error, "Не удалось удалить позицию"),
    };
  }
  const row = (Array.isArray(data) ? data[0] : data) as { affected_players?: number; removed_items?: number; refunded?: number | string } | null;
  const players = Number(row?.affected_players ?? 0);
  const removed = Number(row?.removed_items ?? 0);
  const refunded = Number(row?.refunded ?? 0);
  revalidateGame();
  const name = rowName(item as Record<string, unknown>);
  return {
    success: true,
    message:
      removed > 0
        ? `«${name}» удалён: у ${players} игрок(ов) убрано ${removed} шт.${refunded > 0 ? `, возвращено ${refunded} OVK` : ""}`
        : `«${name}» удалён из каталога`,
  };
}
