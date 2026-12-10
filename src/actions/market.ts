"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isMissingRpc, rpcErrorMessage } from "./rpc-errors";
import {
  MARKET_MIGRATION,
  isMarketCurrency,
  isMarketItemType,
  type IMarketListing,
  type TMarketCurrency,
  type TMarketItemType,
} from "@/lib/game/market";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY_RE = /^[a-z0-9_]{1,40}$/;

export interface IMarketResult {
  success: boolean;
  message: string;
  newBalance?: number;
  newGems?: number;
}

interface IListingRow {
  id: string;
  item_type: string;
  miner_id: number | null;
  upgrade_level: number | null;
  decor_key: string | null;
  parts_amount: number | null;
  price: number | string;
  currency: string;
  status: string;
  created_at: string;
  closed_at: string | null;
  seller_name: string;
  is_mine: boolean;
  bought_by_me: boolean;
}

export async function getMarketListings(
  type: TMarketItemType | null = null
): Promise<{ listings: IMarketListing[]; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { listings: [], error: "Необходимо войти в аккаунт" };

  const { data, error } = await supabase.rpc("get_market_listings", {
    p_type: type && isMarketItemType(type) ? type : null,
    p_limit: 200,
  });
  if (isMissingRpc(error)) return { listings: [], error: MARKET_MIGRATION };
  if (error) return { listings: [], error: rpcErrorMessage(error, "Не удалось загрузить биржу") };

  const rows = (Array.isArray(data) ? data : []) as IListingRow[];
  return {
    listings: rows
      .filter((r) => isMarketItemType(r.item_type) && isMarketCurrency(r.currency))
      .map((r) => ({
        id: r.id,
        itemType: r.item_type as TMarketItemType,
        minerId: r.miner_id === null ? null : Number(r.miner_id),
        upgradeLevel: Number(r.upgrade_level ?? 0),
        decorKey: r.decor_key,
        partsAmount: Number(r.parts_amount ?? 0),
        price: Number(r.price),
        currency: r.currency as TMarketCurrency,
        status: r.status === "sold" || r.status === "canceled" ? r.status : "active",
        createdAt: r.created_at,
        closedAt: r.closed_at,
        sellerName: r.seller_name,
        isMine: Boolean(r.is_mine),
        boughtByMe: Boolean(r.bought_by_me),
      })),
  };
}

export async function createMarketListing(input: {
  type: TMarketItemType;
  item: string;
  amount: number;
  price: number;
  currency: TMarketCurrency;
}): Promise<IMarketResult> {
  if (!isMarketItemType(input.type) || !isMarketCurrency(input.currency)) {
    return { success: false, message: "Неверный лот" };
  }
  const price = Number(input.price);
  if (!Number.isFinite(price) || price <= 0) return { success: false, message: "Укажите цену больше 0" };
  if (input.type === "miner" && !UUID_RE.test(input.item)) return { success: false, message: "Выберите майнер" };
  if (input.type === "decor" && !KEY_RE.test(input.item)) return { success: false, message: "Выберите декор" };
  const amount = Math.floor(Number(input.amount));
  if (input.type === "parts" && (!Number.isFinite(amount) || amount < 1)) {
    return { success: false, message: "Укажите количество деталей" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };

  const { error } = await supabase.rpc("market_create_listing", {
    p_type: input.type,
    p_item: input.type === "parts" ? "" : input.item,
    p_amount: input.type === "parts" ? amount : 0,
    p_price: price,
    p_currency: input.currency,
  });
  if (isMissingRpc(error)) return { success: false, message: MARKET_MIGRATION };
  if (error) return { success: false, message: rpcErrorMessage(error, "Не удалось выставить лот") };

  revalidatePath("/market");
  revalidatePath("/office");
  return { success: true, message: "Лот выставлен на биржу" };
}

export async function buyMarketListing(id: string): Promise<IMarketResult> {
  if (!UUID_RE.test(id)) return { success: false, message: "Лот не найден" };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };

  const { data, error } = await supabase.rpc("market_buy_listing", { p_id: id });
  if (isMissingRpc(error)) return { success: false, message: MARKET_MIGRATION };
  if (error) return { success: false, message: rpcErrorMessage(error, "Покупка не удалась") };

  const row = (data ?? {}) as { new_balance?: number | string; new_gems?: number | string };
  revalidatePath("/market");
  revalidatePath("/office");
  return {
    success: true,
    message: "Покупка завершена — предмет в инвентаре",
    newBalance: row.new_balance === undefined ? undefined : Number(row.new_balance),
    newGems: row.new_gems === undefined ? undefined : Number(row.new_gems),
  };
}

export async function cancelMarketListing(id: string): Promise<IMarketResult> {
  if (!UUID_RE.test(id)) return { success: false, message: "Лот не найден" };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };

  const { error } = await supabase.rpc("market_cancel_listing", { p_id: id });
  if (isMissingRpc(error)) return { success: false, message: MARKET_MIGRATION };
  if (error) return { success: false, message: rpcErrorMessage(error, "Не удалось снять лот") };

  revalidatePath("/market");
  revalidatePath("/office");
  return { success: true, message: "Лот снят, предмет возвращён" };
}
