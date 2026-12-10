"use server";

import { revalidatePath } from "next/cache";
import { getVerifiedAdmin } from "@/lib/admin/guard";
import { getServiceSupabase } from "@/lib/admin/service";
import { isUuid } from "@/lib/donate/server";
import {
  LOOT_BOX_COLORS,
  LOOT_ITEM_TYPES,
  PACKAGE_TYPES,
  PROMO_REWARD_KINDS,
  REWARD_TYPES,
  SEASON_LEVELS,
  type IDonatePackage,
  type ILootBox,
  type ILootBoxItem,
  type IPromoCode,
  type IPromoGrant,
  type ISeason,
  type ISeasonLevel,
  type TPromoRewardKind,
} from "@/lib/donate/catalog";

export interface IAdminDonateResult {
  success: boolean;
  error?: string;
  message?: string;
}

type TDbError = { code?: string; message?: string } | null;

const MIGRATION = "Выполните supabase/donate-migration.sql в Supabase SQL Editor";
const PROMO_MIGRATION = "Выполните supabase/promo-only-migration.sql в Supabase SQL Editor";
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

export async function adminListPackages(): Promise<{ rows: IDonatePackage[]; error?: string } | null> {
  if (!(await getVerifiedAdmin())) return null;
  const { data, error } = await getServiceSupabase().from("donate_packages").select("*").order("sort_order");
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить наборы") };
  return {
    rows: (data ?? []).map((r) => ({
      ...r,
      gems_amount: n(r.gems_amount),
      bonus_gems: n(r.bonus_gems),
      vip_days: n(r.vip_days),
    })) as IDonatePackage[],
  };
}

export async function adminSavePackage(draft: Partial<IDonatePackage>): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const title = text(draft.title, 2, 60);
  if (!title) return { success: false, error: "Название: 2–60 символов" };
  if (!draft.type || !PACKAGE_TYPES.includes(draft.type)) return { success: false, error: "Некорректный тип набора" };
  const gems = int(draft.gems_amount ?? 0, 0, 10_000_000);
  const bonus = int(draft.bonus_gems ?? 0, 0, 10_000_000);
  const vip = int(draft.vip_days ?? 0, 0, 3650);
  const sort = int(draft.sort_order ?? 0, -1000, 100000);
  if (gems === null || bonus === null || vip === null || sort === null) {
    return { success: false, error: "Проверьте числовые поля" };
  }
  const includesPass = draft.type === "season_pass" ? true : Boolean(draft.includes_pass);
  if (gems + bonus === 0 && vip === 0 && !includesPass) return { success: false, error: "Набор должен что-то давать" };
  const row = {
    title,
    description: typeof draft.description === "string" ? draft.description.trim().slice(0, 200) : "",
    type: draft.type,
    gems_amount: gems,
    bonus_gems: bonus,
    vip_days: vip,
    includes_pass: includesPass,
    is_active: draft.is_active !== false,
    is_popular: Boolean(draft.is_popular),
    sort_order: sort,
  };
  const supabase = getServiceSupabase();
  const id = draft.id ? int(draft.id, 1, 1e9) : null;
  const { error } = id
    ? await supabase.from("donate_packages").update(row).eq("id", id)
    : await supabase.from("donate_packages").insert(row);
  if (error) return { success: false, error: dbError(error, "Не удалось сохранить набор") };
  return done(id ? "Набор обновлён" : "Набор создан");
}

function normalizePromo(r: Record<string, unknown>): IPromoCode {
  return {
    code: String(r.code),
    title: typeof r.title === "string" ? r.title : "",
    gems: n(r.gems),
    ovk: n(r.ovk),
    vip_days: n(r.vip_days),
    season_pass: Boolean(r.season_pass),
    package_id: r.package_id === null || r.package_id === undefined ? null : n(r.package_id),
    max_activations: r.max_activations === null || r.max_activations === undefined ? null : n(r.max_activations),
    activations: n(r.activations),
    expires_at: (r.expires_at as string | null) ?? null,
    is_active: Boolean(r.is_active),
    created_at: typeof r.created_at === "string" ? r.created_at : undefined,
  };
}

export async function adminListPromos(): Promise<{ rows: IPromoCode[]; error?: string } | null> {
  if (!(await getVerifiedAdmin())) return null;
  const { data, error } = await getServiceSupabase().from("promo_codes").select("*").order("created_at", { ascending: false }).limit(300);
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить промокоды") };
  return { rows: (data ?? []).map((r) => normalizePromo(r as Record<string, unknown>)) };
}

export interface IAdminPromoDraft {
  code: string;
  title: string;
  kind: TPromoRewardKind;
  amount: number;
  package_id: number | null;
  max_activations: number | null;
  expires_at: string | null;
  is_active: boolean;
}

export async function adminSavePromo(draft: IAdminPromoDraft): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const code = typeof draft.code === "string" ? draft.code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) return { success: false, error: "Код: 3–32 символа A-Z, 0-9, _ или -" };
  const title = typeof draft.title === "string" ? draft.title.trim().slice(0, 60) : "";
  if (!PROMO_REWARD_KINDS.some((k) => k.kind === draft.kind)) return { success: false, error: "Выберите тип награды" };

  const reward = { gems: 0, ovk: 0, vip_days: 0, season_pass: false, package_id: null as number | null };
  if (draft.kind === "gems") {
    const v = int(draft.amount, 1, 10_000_000);
    if (v === null) return { success: false, error: "Gems: целое число от 1 до 10 000 000" };
    reward.gems = v;
  } else if (draft.kind === "vip") {
    const v = int(draft.amount, 1, 365);
    if (v === null) return { success: false, error: "VIP: от 1 до 365 дней" };
    reward.vip_days = v;
  } else if (draft.kind === "ovk") {
    const v = dec(draft.amount, 0.01, 1e13);
    if (v === null) return { success: false, error: "OVK: число больше 0" };
    reward.ovk = v;
  } else if (draft.kind === "season_pass") {
    reward.season_pass = true;
  } else {
    const v = int(draft.package_id, 1, 1e9);
    if (v === null) return { success: false, error: "Выберите набор" };
    reward.package_id = v;
  }

  const rawMax = draft.max_activations;
  const max = rawMax === null || rawMax === undefined || Number(rawMax) === 0 ? null : int(rawMax, 1, 10_000_000);
  if (rawMax && max === null) return { success: false, error: "Некорректный лимит активаций" };
  let expires: string | null = null;
  if (draft.expires_at) {
    const at = Date.parse(draft.expires_at);
    if (!Number.isFinite(at)) return { success: false, error: "Некорректная дата окончания" };
    expires = new Date(at).toISOString();
  }
  const { error } = await getServiceSupabase()
    .from("promo_codes")
    .upsert(
      { code, title, ...reward, max_activations: max, expires_at: expires, is_active: draft.is_active !== false },
      { onConflict: "code" }
    );
  if (error) {
    if (["42703", "PGRST204"].includes(error.code ?? "")) return { success: false, error: PROMO_MIGRATION };
    return { success: false, error: dbError(error, "Не удалось сохранить промокод") };
  }
  return done(`Промокод ${code} сохранён`);
}

export async function adminTogglePromo(code: string, active: boolean): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const { error } = await getServiceSupabase().from("promo_codes").update({ is_active: Boolean(active) }).eq("code", String(code).toUpperCase());
  if (error) return { success: false, error: dbError(error, "Не удалось изменить промокод") };
  return done(active ? "Промокод включён" : "Промокод отключён");
}

export interface IAdminPromoActivation {
  code: string;
  user_id: string;
  username: string | null;
  activated_at: string;
  grant: IPromoGrant | null;
}

export async function adminListPromoActivations(filter: { code?: string; page?: number }): Promise<
  { rows: IAdminPromoActivation[]; total: number; error?: string } | null
> {
  if (!(await getVerifiedAdmin())) return null;
  const supabase = getServiceSupabase();
  const page = int(filter.page ?? 1, 1, 100000) ?? 1;
  const pageSize = 25;
  let query = supabase.from("promo_activations").select("*", { count: "exact" });
  const code = (filter.code ?? "").trim().toUpperCase();
  if (code) query = query.eq("code", code);
  const { data, error, count } = await query
    .order("activated_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (error) return { rows: [], total: 0, error: dbError(error, "Не удалось загрузить историю активаций") };
  const rows = (data ?? []) as Record<string, unknown>[];
  const userIds = Array.from(new Set(rows.map((r) => String(r.user_id))));
  const { data: profiles } = userIds.length
    ? await supabase.from("profiles").select("id, username").in("id", userIds)
    : { data: [] as { id: string; username: string | null }[] };
  const names = new Map((profiles ?? []).map((p: { id: string; username: string | null }) => [p.id, p.username]));
  return {
    total: count ?? 0,
    rows: rows.map((r) => {
      const g = r.granted as Record<string, unknown> | null | undefined;
      return {
        code: String(r.code),
        user_id: String(r.user_id),
        username: names.get(String(r.user_id)) ?? null,
        activated_at: String(r.activated_at),
        grant:
          g && Object.keys(g).length > 0
            ? {
                gems: n(g.gems),
                ovk: n(g.ovk),
                vip_days: n(g.vip_days),
                season_pass: Boolean(g.season_pass),
                package_title: typeof g.package_title === "string" ? g.package_title : null,
              }
            : null,
      };
    }),
  };
}

export async function adminListSeasons(): Promise<{ rows: ISeason[]; error?: string } | null> {
  if (!(await getVerifiedAdmin())) return null;
  const { data, error } = await getServiceSupabase().from("seasons").select("*").order("id", { ascending: false });
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить сезоны") };
  return {
    rows: (data ?? []).map((r) => ({ ...r, pass_price_gems: n(r.pass_price_gems), points_per_level: n(r.points_per_level) })) as ISeason[],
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
  patch: { title: string; ends_at: string; pass_price_gems: number; points_per_level: number }
): Promise<IAdminDonateResult> {
  if (!(await getVerifiedAdmin())) return DENIED;
  const v = int(id, 1, 1e9);
  const title = text(patch.title, 2, 60);
  const gems = int(patch.pass_price_gems, 0, 10_000_000);
  const ppl = int(patch.points_per_level, 1, 100000);
  const ends = Date.parse(patch.ends_at);
  if (v === null || !title || gems === null || ppl === null || !Number.isFinite(ends)) {
    return { success: false, error: "Проверьте поля сезона" };
  }
  const { error } = await getServiceSupabase()
    .from("seasons")
    .update({ title, ends_at: new Date(ends).toISOString(), pass_price_gems: gems, points_per_level: ppl })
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
  promoActivations: number;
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
  const { count } = await supabase.from("promo_activations").select("code", { count: "exact", head: true }).eq("user_id", userId);
  return {
    gems: n((profile as { gems?: number } | null)?.gems),
    vipUntil: ((profile as { vip_until?: string | null } | null)?.vip_until ?? null),
    hasPass,
    seasonPoints,
    promoActivations: count ?? 0,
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
