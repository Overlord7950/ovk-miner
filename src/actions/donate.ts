"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { rpcErrorMessage } from "./rpc-errors";
import {
  GEM_BOOSTERS,
  SEASON_LEVELS,
  type IDonateOrder,
  type IDonatePackage,
  type ILootBox,
  type ILootBoxItem,
  type IPaymentProvider,
  type ISeasonPassView,
  type TBoosterKind,
  type TLootItemType,
  type TRewardType,
} from "@/lib/donate/catalog";

const MIGRATION_HINT = "Донат ещё не включён на сервере. Выполните supabase/donate-migration.sql";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type TRpcError = { code?: string; message?: string } | null;

function describe(error: TRpcError, fallback: string): string {
  if (error && ["PGRST202", "PGRST205", "42883", "42P01", "42703"].includes(error.code ?? "")) return MIGRATION_HINT;
  return rpcErrorMessage(error, fallback);
}

async function authed() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export interface IDonateCatalog {
  providers: IPaymentProvider[];
  packages: IDonatePackage[];
  boxes: ILootBox[];
  error?: string;
}

export interface IDonateOpResult {
  success: boolean;
  message: string;
  newGems?: number;
  newBalance?: number;
  vipUntil?: string | null;
}

export interface ILootOpenResult extends IDonateOpResult {
  itemId?: number;
  itemType?: TLootItemType;
  itemValue?: number;
  label?: string;
}

const num = (v: unknown) => Number(v ?? 0);

export async function getDonateCatalog(): Promise<IDonateCatalog> {
  const { supabase } = await authed();
  const [providers, packages, boxes, items] = await Promise.all([
    supabase.from("payment_providers").select("*").eq("is_enabled", true).order("sort_order"),
    supabase.from("donate_packages").select("*").eq("is_active", true).order("sort_order"),
    supabase.from("loot_boxes").select("*").eq("is_active", true).order("sort_order"),
    supabase.from("loot_box_items").select("*").order("weight", { ascending: false }),
  ]);
  const error = providers.error ?? packages.error ?? boxes.error ?? items.error;
  if (error) return { providers: [], packages: [], boxes: [], error: describe(error, "Не удалось загрузить магазин доната") };

  const itemRows: ILootBoxItem[] = (items.data ?? []).map((r) => ({
    id: num(r.id),
    box_id: num(r.box_id),
    item_type: r.item_type as TLootItemType,
    item_value: num(r.item_value),
    label: String(r.label ?? ""),
    weight: num(r.weight),
  }));

  return {
    providers: (providers.data ?? []).map((r) => ({ ...r, min_amount: num(r.min_amount) })) as IPaymentProvider[],
    packages: (packages.data ?? []).map((r) => ({
      ...r,
      price_uzs: num(r.price_uzs),
      price_usd: num(r.price_usd),
      gems_amount: num(r.gems_amount),
      bonus_gems: num(r.bonus_gems),
      vip_days: num(r.vip_days),
    })) as IDonatePackage[],
    boxes: (boxes.data ?? []).map((r) => ({
      ...r,
      price_ovk: num(r.price_ovk),
      price_gems: num(r.price_gems),
      items: itemRows.filter((i) => i.box_id === num(r.id)),
    })) as ILootBox[],
  };
}

export async function getMyOrders(): Promise<IDonateOrder[]> {
  const { supabase, user } = await authed();
  if (!user) return [];
  const { data } = await supabase
    .from("donate_orders")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(10);
  return (data ?? []).map((r) => ({ ...r, amount: num(r.amount), order_no: num(r.order_no) })) as IDonateOrder[];
}

export async function getOrderStatus(orderId: string): Promise<IDonateOrder | null> {
  if (!UUID_RE.test(orderId)) return null;
  const { supabase, user } = await authed();
  if (!user) return null;
  const { data } = await supabase.from("donate_orders").select("*").eq("id", orderId).eq("user_id", user.id).maybeSingle();
  return data ? ({ ...data, amount: num(data.amount), order_no: num(data.order_no) } as IDonateOrder) : null;
}

export async function getWallet(): Promise<{ gems: number; vipUntil: string | null } | null> {
  const { supabase, user } = await authed();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("gems, vip_until").eq("id", user.id).maybeSingle();
  if (!data) return null;
  return { gems: num(data.gems), vipUntil: (data.vip_until as string | null) ?? null };
}

export async function redeemPromoCode(code: string): Promise<IDonateOpResult> {
  const clean = typeof code === "string" ? code.trim().toUpperCase() : "";
  if (!/^[A-Z0-9_-]{3,32}$/.test(clean)) return { success: false, message: "Некорректный промокод" };
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("redeem_promo", { p_code: clean });
  if (error) return { success: false, message: describe(error, "Не удалось активировать промокод") };
  const row = data as { gems: number; ovk: number | string; vip_days: number; new_gems: number; new_balance: number | string; vip_until: string | null };
  const parts = [
    num(row.gems) > 0 ? `+${num(row.gems)} Gems` : "",
    num(row.ovk) > 0 ? `+${num(row.ovk)} OVK` : "",
    num(row.vip_days) > 0 ? `VIP +${num(row.vip_days)} дн.` : "",
  ].filter(Boolean);
  revalidatePath("/donate");
  return {
    success: true,
    message: `Промокод активирован: ${parts.join(" · ") || "награда получена"}`,
    newGems: num(row.new_gems),
    newBalance: num(row.new_balance),
    vipUntil: row.vip_until,
  };
}

export async function buyGemBooster(kind: TBoosterKind): Promise<IDonateOpResult> {
  const booster = GEM_BOOSTERS.find((b) => b.kind === kind);
  if (!booster) return { success: false, message: "Неизвестный бустер" };
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("buy_gem_booster", { p_kind: kind });
  if (error) return { success: false, message: describe(error, "Не удалось купить бустер") };
  const row = data as { ovk_gained: number | string; parts_gained: number; new_gems: number; new_balance: number | string };
  const gained = num(row.ovk_gained) > 0 ? `+${num(row.ovk_gained).toFixed(2)} OVK` : `+${num(row.parts_gained)} деталей`;
  revalidatePath("/office");
  return { success: true, message: `${booster.title}: ${gained}`, newGems: num(row.new_gems), newBalance: num(row.new_balance) };
}

export async function getSeasonPass(): Promise<{ data?: ISeasonPassView; error?: string }> {
  const { supabase, user } = await authed();
  if (!user) return { error: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("get_season_pass");
  if (error) return { error: describe(error, "Не удалось загрузить пропуск") };
  const raw = (data ?? {}) as {
    season: ISeasonPassView["season"];
    levels: { level: number; free_reward_type: TRewardType; free_reward_amount: number | string; vip_reward_type: TRewardType; vip_reward_amount: number | string }[];
    progress: { points: number; has_vip_pass: boolean; claimed_free: number[]; claimed_vip: number[] } | null;
  };
  return {
    data: {
      season: raw.season
        ? {
            ...raw.season,
            pass_price_gems: num(raw.season.pass_price_gems),
            pass_price_uzs: num(raw.season.pass_price_uzs),
            pass_price_usd: num(raw.season.pass_price_usd),
            points_per_level: Math.max(1, num(raw.season.points_per_level)),
          }
        : null,
      levels: (raw.levels ?? []).map((l) => ({
        level: num(l.level),
        free_reward_type: l.free_reward_type,
        free_reward_amount: num(l.free_reward_amount),
        vip_reward_type: l.vip_reward_type,
        vip_reward_amount: num(l.vip_reward_amount),
      })),
      progress: raw.progress
        ? {
            points: num(raw.progress.points),
            has_vip_pass: Boolean(raw.progress.has_vip_pass),
            claimed_free: (raw.progress.claimed_free ?? []).map(Number),
            claimed_vip: (raw.progress.claimed_vip ?? []).map(Number),
          }
        : null,
    },
  };
}

export async function claimSeasonReward(level: number, track: "free" | "vip"): Promise<IDonateOpResult> {
  if (!Number.isInteger(level) || level < 1 || level > SEASON_LEVELS) return { success: false, message: "Некорректный уровень" };
  if (track !== "free" && track !== "vip") return { success: false, message: "Некорректная дорожка" };
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("claim_season_reward", { p_level: level, p_track: track });
  if (error) return { success: false, message: describe(error, "Не удалось получить награду") };
  const row = data as { new_gems: number; new_balance: number | string };
  revalidatePath("/pass");
  return { success: true, message: `Награда уровня ${level} получена`, newGems: num(row.new_gems), newBalance: num(row.new_balance) };
}

export async function buySeasonPassWithGems(): Promise<IDonateOpResult> {
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("buy_season_pass_gems");
  if (error) return { success: false, message: describe(error, "Не удалось купить пропуск") };
  const row = data as { new_gems: number };
  revalidatePath("/pass");
  return { success: true, message: "VIP-пропуск активирован!", newGems: num(row.new_gems) };
}

export async function openLootBox(boxId: number, currency: "ovk" | "gems"): Promise<ILootOpenResult> {
  if (!Number.isInteger(boxId) || boxId < 1) return { success: false, message: "Некорректный кейс" };
  if (currency !== "ovk" && currency !== "gems") return { success: false, message: "Некорректная валюта" };
  const { supabase, user } = await authed();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("open_loot_box", { p_box_id: boxId, p_currency: currency });
  if (error) return { success: false, message: describe(error, "Не удалось открыть кейс") };
  const row = data as { item_id: number; item_type: TLootItemType; item_value: number | string; label: string; new_gems: number; new_balance: number | string };
  revalidatePath("/office");
  return {
    success: true,
    message: `Выпало: ${row.label}`,
    itemId: num(row.item_id),
    itemType: row.item_type,
    itemValue: num(row.item_value),
    label: row.label,
    newGems: num(row.new_gems),
    newBalance: num(row.new_balance),
  };
}
