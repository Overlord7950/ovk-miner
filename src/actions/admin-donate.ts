"use server";

import { revalidatePath } from "next/cache";
import { getVerifiedAdmin } from "@/lib/admin/guard";
import { getServiceSupabase } from "@/lib/admin/service";
import { completeOrder, isUuid, revokeOrder } from "@/lib/donate/server";
import {
  LOOT_BOX_COLORS,
  LOOT_ITEM_TYPES,
  ORDER_STATUSES,
  PACKAGE_TYPES,
  REWARD_TYPES,
  SEASON_LEVELS,
  isProviderId,
  type IDonateOrder,
  type IDonatePackage,
  type ILootBox,
  type ILootBoxItem,
  type IPaymentProvider,
  type IPromoCode,
  type ISeason,
  type ISeasonLevel,
  type TOrderStatus,
  type TPaymentProviderId,
} from "@/lib/donate/catalog";

export interface IAdminDonateResult {
  success: boolean;
  error?: string;
  message?: string;
}

type TDbError = { code?: string; message?: string } | null;

const MIGRATION = "Выполните supabase/donate-migration.sql в Supabase SQL Editor";
const DENIED: IAdminDonateResult = { success: false, error: "Нет доступа администратора" };

function dbError(error: TDbError, fallback: string): string {
  if (!error) return fallback;
  if (["42P01", "PGRST205", "42883", "PGRST202", "42703", "PGRST204"].includes(error.code ?? "")) return MIGRATION;
  if (error.code === "23505") return "Запись с таким ключом уже существует";
  if (error.code === "23514") return "Значение не прошло проверку БД (CHECK)";
  if (error.code === "23503") return "Запись используется в других таблицах";
  if (error.code === "P0001" && error.message) return error.message;
  return `${fallback} (${error.code ?? "?"})`;
}

function done(message: string): IAdminDonateResult {
  revalidatePath("/admin");
  revalidatePath("/donate");
  revalidatePath("/pass");
  revalidatePath("/shop");
  return { success: true, message };
}

function int(value: unknown, min: number, max: number): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

function dec(value: unknown, min: number, max: number): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : null;
}

function text(value: unknown, min: number, max: number): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t.length >= min && t.length <= max ? t : null;
}

const n = (v: unknown) => Number(v ?? 0);

export async function adminGetProviders(): Promise<{ rows: IPaymentProvider[]; error?: string } | null> {
  if (!(await getVerifiedAdmin())) return null;
  const { data, error } = await getServiceSupabase().from("payment_providers").select("*").order("sort_order");
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить шлюзы") };
  return { rows: (data ?? []).map((r) => ({ ...r, min_amount: n(r.min_amount) })) as IPaymentProvider[] };
}

export async function adminUpdateProvider(
  id: TPaymentProviderId,
  patch: { is_enabled?: boolean; min_amount?: number; sort_order?: number; name?: string }
): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  if (!isProviderId(id)) return { success: false, error: "Неизвестный шлюз" };
  const update: Record<string, unknown> = {};
  if (typeof patch.is_enabled === "boolean") update.is_enabled = patch.is_enabled;
  if (patch.min_amount !== undefined) {
    const v = dec(patch.min_amount, 0, 1e9);
    if (v === null) return { success: false, error: "Некорректная минимальная сумма" };
    update.min_amount = v;
  }
  if (patch.sort_order !== undefined) {
    const v = int(patch.sort_order, -1000, 1000);
    if (v === null) return { success: false, error: "Некорректный порядок" };
    update.sort_order = v;
  }
  if (patch.name !== undefined) {
    const v = text(patch.name, 2, 40);
    if (!v) return { success: false, error: "Название: 2–40 символов" };
    update.name = v;
  }
  const { error } = await getServiceSupabase().from("payment_providers").update(update).eq("id", id);
  if (error) return { success: false, error: dbError(error, "Не удалось сохранить шлюз") };
  return done("Шлюз сохранён");
}

export interface IAdminOrderRow extends IDonateOrder {
  username: string | null;
  package_title: string | null;
}

export async function adminListOrders(filter: {
  status?: TOrderStatus | "";
  provider?: TPaymentProviderId | "";
  search?: string;
  page?: number;
}): Promise<{ rows: IAdminOrderRow[]; total: number; error?: string } | null> {
  if (!(await getVerifiedAdmin())) return null;
  const supabase = getServiceSupabase();
  const page = int(filter.page ?? 1, 1, 100000) ?? 1;
  const pageSize = 25;
  let query = supabase.from("donate_orders").select("*", { count: "exact" });
  if (filter.status && ORDER_STATUSES.includes(filter.status)) query = query.eq("status", filter.status);
  if (filter.provider && isProviderId(filter.provider)) query = query.eq("provider", filter.provider);
  const search = (filter.search ?? "").trim();
  if (search) {
    if (isUuid(search)) query = query.or(`id.eq.${search},user_id.eq.${search}`);
    else if (/^\d{1,12}$/.test(search)) query = query.eq("order_no", Number(search));
    else query = query.eq("provider_tx_id", search);
  }
  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (error) return { rows: [], total: 0, error: dbError(error, "Не удалось загрузить заказы") };

  const rows = (data ?? []) as Record<string, unknown>[];
  const userIds = Array.from(new Set(rows.map((r) => String(r.user_id))));
  const pkgIds = Array.from(new Set(rows.map((r) => Number(r.package_id))));
  const [profiles, packages] = await Promise.all([
    userIds.length ? supabase.from("profiles").select("id, username").in("id", userIds) : Promise.resolve({ data: [] }),
    pkgIds.length ? supabase.from("donate_packages").select("id, title").in("id", pkgIds) : Promise.resolve({ data: [] }),
  ]);
  const names = new Map((profiles.data ?? []).map((p: { id: string; username: string | null }) => [p.id, p.username]));
  const titles = new Map((packages.data ?? []).map((p: { id: number; title: string }) => [p.id, p.title]));

  return {
    total: count ?? 0,
    rows: rows.map((r) => ({
      ...(r as unknown as IDonateOrder),
      amount: n(r.amount),
      order_no: n(r.order_no),
      username: names.get(String(r.user_id)) ?? null,
      package_title: titles.get(Number(r.package_id)) ?? null,
    })),
  };
}

export async function adminConfirmOrder(orderId: string): Promise<IAdminDonateResult> {
  const admin = await getVerifiedAdmin();
  if (!admin) return DENIED;
  if (!isUuid(orderId)) return { success: false, error: "Некорректный заказ" };
  try {
    const result = await completeOrder(orderId, `manual:${admin.userId.slice(0, 8)}`);
    return done(result.alreadyPaid ? "Заказ уже был оплачен" : "Оплата подтверждена, награда начислена");
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Не удалось подтвердить" };
  }
}

export async function adminCancelOrder(orderId: string): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  if (!isUuid(orderId)) return { success: false, error: "Некорректный заказ" };
  try {
    await revokeOrder(orderId, "admin");
    return done("Заказ отменён");
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Не удалось отменить" };
  }
}

export async function adminListPackages(): Promise<{ rows: IDonatePackage[]; error?: string } | null> {
  if (!(await getVerifiedAdmin())) return null;
  const { data, error } = await getServiceSupabase().from("donate_packages").select("*").order("sort_order");
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить пакеты") };
  return {
    rows: (data ?? []).map((r) => ({ ...r, price_uzs: n(r.price_uzs), price_usd: n(r.price_usd) })) as IDonatePackage[],
  };
}

export async function adminSavePackage(draft: Partial<IDonatePackage>): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const title = text(draft.title, 2, 60);
  if (!title) return { success: false, error: "Название: 2–60 символов" };
  if (!draft.type || !PACKAGE_TYPES.includes(draft.type)) return { success: false, error: "Некорректный тип пакета" };
  const gems = int(draft.gems_amount ?? 0, 0, 10_000_000);
  const bonus = int(draft.bonus_gems ?? 0, 0, 10_000_000);
  const vip = int(draft.vip_days ?? 0, 0, 3650);
  const uzs = dec(draft.price_uzs ?? 0, 0, 1e11);
  const usd = dec(draft.price_usd ?? 0, 0, 1e7);
  const sort = int(draft.sort_order ?? 0, -1000, 100000);
  if (gems === null || bonus === null || vip === null || uzs === null || usd === null || sort === null) {
    return { success: false, error: "Проверьте числовые поля" };
  }
  if (uzs <= 0 && usd <= 0) return { success: false, error: "Укажите цену хотя бы в одной валюте" };
  const row = {
    title,
    description: typeof draft.description === "string" ? draft.description.trim().slice(0, 200) : "",
    type: draft.type,
    gems_amount: gems,
    bonus_gems: bonus,
    vip_days: vip,
    includes_pass: draft.type === "season_pass" ? true : Boolean(draft.includes_pass),
    price_uzs: uzs,
    price_usd: usd,
    is_active: draft.is_active !== false,
    is_popular: Boolean(draft.is_popular),
    sort_order: sort,
  };
  const supabase = getServiceSupabase();
  const id = draft.id ? int(draft.id, 1, 1e9) : null;
  const { error } = id
    ? await supabase.from("donate_packages").update(row).eq("id", id)
    : await supabase.from("donate_packages").insert(row);
  if (error) return { success: false, error: dbError(error, "Не удалось сохранить пакет") };
  return done(id ? "Пакет обновлён" : "Пакет создан");
}

export async function adminListPromos(): Promise<{ rows: IPromoCode[]; error?: string } | null> {
  if (!(await getVerifiedAdmin())) return null;
  const { data, error } = await getServiceSupabase().from("promo_codes").select("*").order("created_at", { ascending: false }).limit(200);
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить промокоды") };
  return { rows: (data ?? []).map((r) => ({ ...r, ovk: n(r.ovk) })) as IPromoCode[] };
}

export async function adminSavePromo(draft: {
  code: string;
  gems: number;
  ovk: number;
  vip_days: number;
  max_activations: number | null;
  expires_at: string | null;
  is_active: boolean;
}): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const code = typeof draft.code === "string" ? draft.code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) return { success: false, error: "Код: 3–32 символа A-Z, 0-9, _ или -" };
  const gems = int(draft.gems ?? 0, 0, 10_000_000);
  const ovk = Number(draft.ovk ?? 0);
  const vip = int(draft.vip_days ?? 0, 0, 365);
  const max = draft.max_activations === null || draft.max_activations === undefined || Number(draft.max_activations) === 0
    ? null
    : int(draft.max_activations, 1, 10_000_000);
  if (gems === null || vip === null || !Number.isFinite(ovk) || ovk < 0 || ovk > 1e13) return { success: false, error: "Проверьте награды" };
  if (draft.max_activations && max === null) return { success: false, error: "Некорректный лимит активаций" };
  if (gems === 0 && ovk === 0 && vip === 0) return { success: false, error: "Промокод должен что-то давать" };
  let expires: string | null = null;
  if (draft.expires_at) {
    const at = Date.parse(draft.expires_at);
    if (!Number.isFinite(at)) return { success: false, error: "Некорректная дата окончания" };
    expires = new Date(at).toISOString();
  }
  const { error } = await getServiceSupabase()
    .from("promo_codes")
    .upsert({ code, gems, ovk, vip_days: vip, max_activations: max, expires_at: expires, is_active: draft.is_active !== false }, { onConflict: "code" });
  if (error) return { success: false, error: dbError(error, "Не удалось сохранить промокод") };
  return done(`Промокод ${code} сохранён`);
}

export async function adminTogglePromo(code: string, active: boolean): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const { error } = await getServiceSupabase().from("promo_codes").update({ is_active: Boolean(active) }).eq("code", String(code).toUpperCase());
  if (error) return { success: false, error: dbError(error, "Не удалось изменить промокод") };
  return done(active ? "Промокод включён" : "Промокод отключён");
}

export async function adminListSeasons(): Promise<{ rows: ISeason[]; error?: string } | null> {
  if (!(await getVerifiedAdmin())) return null;
  const { data, error } = await getServiceSupabase().from("seasons").select("*").order("id", { ascending: false });
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить сезоны") };
  return {
    rows: (data ?? []).map((r) => ({ ...r, pass_price_uzs: n(r.pass_price_uzs), pass_price_usd: n(r.pass_price_usd) })) as ISeason[],
  };
}

export async function adminCreateSeason(title: string, days: number): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const t = text(title, 2, 60);
  const d = int(days, 1, 365);
  if (!t || d === null) return { success: false, error: "Название 2–60 символов и срок 1–365 дней" };
  const { error } = await getServiceSupabase().rpc("admin_create_season", { p_title: t, p_days: d });
  if (error) return { success: false, error: dbError(error, "Не удалось создать сезон") };
  return done("Сезон создан с 30 уровнями наград");
}

export async function adminActivateSeason(id: number): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const v = int(id, 1, 1e9);
  if (v === null) return { success: false, error: "Некорректный сезон" };
  const { error } = await getServiceSupabase().rpc("admin_activate_season", { p_season: v });
  if (error) return { success: false, error: dbError(error, "Не удалось активировать сезон") };
  return done("Сезон активирован");
}

export async function adminUpdateSeason(
  id: number,
  patch: { title: string; ends_at: string; pass_price_gems: number; pass_price_uzs: number; pass_price_usd: number; points_per_level: number }
): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const v = int(id, 1, 1e9);
  const title = text(patch.title, 2, 60);
  const gems = int(patch.pass_price_gems, 0, 10_000_000);
  const uzs = dec(patch.pass_price_uzs, 0, 1e11);
  const usd = dec(patch.pass_price_usd, 0, 1e7);
  const ppl = int(patch.points_per_level, 1, 100000);
  const ends = Date.parse(patch.ends_at);
  if (v === null || !title || gems === null || uzs === null || usd === null || ppl === null || !Number.isFinite(ends)) {
    return { success: false, error: "Проверьте поля сезона" };
  }
  const { error } = await getServiceSupabase()
    .from("seasons")
    .update({ title, ends_at: new Date(ends).toISOString(), pass_price_gems: gems, pass_price_uzs: uzs, pass_price_usd: usd, points_per_level: ppl })
    .eq("id", v);
  if (error) return { success: false, error: dbError(error, "Не удалось сохранить сезон") };
  return done("Сезон сохранён");
}

export async function adminGetSeasonLevels(seasonId: number): Promise<{ rows: ISeasonLevel[]; error?: string } | null> {
  if (!(await getVerifiedAdmin())) return null;
  const { data, error } = await getServiceSupabase().from("season_levels").select("*").eq("season_id", seasonId).order("level");
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить уровни") };
  return {
    rows: (data ?? []).map((r) => ({
      level: n(r.level),
      free_reward_type: r.free_reward_type,
      free_reward_amount: n(r.free_reward_amount),
      vip_reward_type: r.vip_reward_type,
      vip_reward_amount: n(r.vip_reward_amount),
    })) as ISeasonLevel[],
  };
}

export async function adminSaveSeasonLevels(seasonId: number, levels: ISeasonLevel[]): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const sid = int(seasonId, 1, 1e9);
  if (sid === null || !Array.isArray(levels) || levels.length === 0 || levels.length > SEASON_LEVELS) {
    return { success: false, error: "Некорректные уровни" };
  }
  const rows = [];
  for (const l of levels) {
    const level = int(l.level, 1, SEASON_LEVELS);
    const fa = Number(l.free_reward_amount);
    const va = Number(l.vip_reward_amount);
    if (
      level === null ||
      !REWARD_TYPES.includes(l.free_reward_type) ||
      !REWARD_TYPES.includes(l.vip_reward_type) ||
      !Number.isFinite(fa) || fa < 0 || fa > 1e13 ||
      !Number.isFinite(va) || va < 0 || va > 1e13
    ) {
      return { success: false, error: `Ошибка в уровне ${l.level}` };
    }
    rows.push({ season_id: sid, level, free_reward_type: l.free_reward_type, free_reward_amount: fa, vip_reward_type: l.vip_reward_type, vip_reward_amount: va });
  }
  const { error } = await getServiceSupabase().from("season_levels").upsert(rows, { onConflict: "season_id,level" });
  if (error) return { success: false, error: dbError(error, "Не удалось сохранить награды") };
  return done("Награды пропуска сохранены");
}

export async function adminListLootBoxes(): Promise<{ rows: ILootBox[]; error?: string } | null> {
  if (!(await getVerifiedAdmin())) return null;
  const supabase = getServiceSupabase();
  const [boxes, items] = await Promise.all([
    supabase.from("loot_boxes").select("*").order("sort_order"),
    supabase.from("loot_box_items").select("*").order("id"),
  ]);
  const error = boxes.error ?? items.error;
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить кейсы") };
  const all = (items.data ?? []).map((i) => ({ ...i, item_value: n(i.item_value) })) as ILootBoxItem[];
  return {
    rows: (boxes.data ?? []).map((b) => ({
      ...b,
      price_ovk: n(b.price_ovk),
      items: all.filter((i) => i.box_id === b.id),
    })) as ILootBox[],
  };
}

export async function adminSaveLootBox(draft: Partial<ILootBox>): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const title = text(draft.title, 2, 60);
  const ovk = Number(draft.price_ovk ?? 0);
  const gems = int(draft.price_gems ?? 0, 0, 10_000_000);
  const sort = int(draft.sort_order ?? 0, -1000, 100000);
  const color = LOOT_BOX_COLORS.includes(draft.color as (typeof LOOT_BOX_COLORS)[number]) ? draft.color : "cyan";
  if (!title || gems === null || sort === null || !Number.isFinite(ovk) || ovk < 0 || ovk > 1e13) {
    return { success: false, error: "Проверьте поля кейса" };
  }
  if (ovk <= 0 && gems <= 0) return { success: false, error: "Укажите цену в OVK или Gems" };
  const row = {
    title,
    description: typeof draft.description === "string" ? draft.description.trim().slice(0, 200) : "",
    price_ovk: ovk,
    price_gems: gems,
    color,
    is_active: draft.is_active !== false,
    sort_order: sort,
  };
  const supabase = getServiceSupabase();
  const id = draft.id ? int(draft.id, 1, 1e9) : null;
  const { error } = id ? await supabase.from("loot_boxes").update(row).eq("id", id) : await supabase.from("loot_boxes").insert(row);
  if (error) return { success: false, error: dbError(error, "Не удалось сохранить кейс") };
  return done(id ? "Кейс обновлён" : "Кейс создан");
}

export async function adminSaveLootItem(draft: Partial<ILootBoxItem>): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const boxId = int(draft.box_id, 1, 1e9);
  const weight = int(draft.weight, 1, 1_000_000);
  const value = Number(draft.item_value);
  if (boxId === null || weight === null || !draft.item_type || !LOOT_ITEM_TYPES.includes(draft.item_type) || !Number.isFinite(value) || value <= 0 || value > 1e13) {
    return { success: false, error: "Проверьте поля предмета" };
  }
  if (draft.item_type === "miner" && (!Number.isInteger(value) || value > 100000)) {
    return { success: false, error: "Для майнера укажите номер из каталога" };
  }
  const row = {
    box_id: boxId,
    item_type: draft.item_type,
    item_value: value,
    label: typeof draft.label === "string" ? draft.label.trim().slice(0, 60) : "",
    weight,
  };
  const supabase = getServiceSupabase();
  const id = draft.id ? int(draft.id, 1, 1e9) : null;
  const { error } = id ? await supabase.from("loot_box_items").update(row).eq("id", id) : await supabase.from("loot_box_items").insert(row);
  if (error) return { success: false, error: dbError(error, "Не удалось сохранить предмет") };
  return done("Предмет сохранён");
}

export async function adminDeleteLootItem(id: number): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const v = int(id, 1, 1e9);
  if (v === null) return { success: false, error: "Некорректный предмет" };
  const { error } = await getServiceSupabase().from("loot_box_items").delete().eq("id", v);
  if (error) return { success: false, error: dbError(error, "Не удалось удалить предмет") };
  return done("Предмет удалён");
}

export interface IPlayerDonateInfo {
  gems: number;
  vipUntil: string | null;
  hasPass: boolean;
  seasonPoints: number;
  paidOrders: number;
}

export async function adminGetPlayerDonate(userId: string): Promise<IPlayerDonateInfo | { error: string } | null> {
  if (!(await getVerifiedAdmin())) return null;
  if (!isUuid(userId)) return { error: "Некорректный игрок" };
  const supabase = getServiceSupabase();
  const { data: profile, error } = await supabase.from("profiles").select("gems, vip_until").eq("id", userId).maybeSingle();
  if (error) return { error: dbError(error, "Не удалось загрузить донат игрока") };
  const { data: season } = await supabase.from("seasons").select("id").eq("is_active", true).maybeSingle();
  let hasPass = false;
  let seasonPoints = 0;
  if (season) {
    const { data: progress } = await supabase
      .from("user_season_progress")
      .select("points, has_vip_pass")
      .eq("user_id", userId)
      .eq("season_id", (season as { id: number }).id)
      .maybeSingle();
    hasPass = Boolean((progress as { has_vip_pass?: boolean } | null)?.has_vip_pass);
    seasonPoints = n((progress as { points?: number } | null)?.points);
  }
  const { count } = await supabase.from("donate_orders").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "paid");
  return {
    gems: n((profile as { gems?: number } | null)?.gems),
    vipUntil: ((profile as { vip_until?: string | null } | null)?.vip_until ?? null),
    hasPass,
    seasonPoints,
    paidOrders: count ?? 0,
  };
}

export async function adminAdjustGems(userId: string, delta: number): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const v = int(delta, -10_000_000, 10_000_000);
  if (!isUuid(userId) || v === null || v === 0) return { success: false, error: "Укажите ненулевое целое количество Gems" };
  const { data, error } = await getServiceSupabase().rpc("admin_adjust_gems", { p_user: userId, p_delta: v });
  if (error) return { success: false, error: dbError(error, "Не удалось изменить Gems") };
  return done(`Gems игрока: ${n(data)}`);
}

export async function adminGrantVip(userId: string, days: number): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const v = int(days, 0, 3650);
  if (!isUuid(userId) || v === null) return { success: false, error: "Дней VIP: от 0 до 3650" };
  const { data, error } = await getServiceSupabase().rpc("admin_grant_vip", { p_user: userId, p_days: v });
  if (error) return { success: false, error: dbError(error, "Не удалось выдать VIP") };
  return done(v === 0 ? "VIP снят" : `VIP до ${new Date(String(data)).toLocaleString("ru-RU")}`);
}

export async function adminSetSeasonPass(userId: string, active: boolean): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  if (!isUuid(userId)) return { success: false, error: "Некорректный игрок" };
  const { error } = await getServiceSupabase().rpc("admin_set_season_pass", { p_user: userId, p_active: Boolean(active) });
  if (error) return { success: false, error: dbError(error, "Не удалось изменить пропуск") };
  return done(active ? "VIP-пропуск активирован" : "VIP-пропуск снят");
}
