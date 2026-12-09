import { getServiceSupabase } from "@/lib/admin/service";
import { readSupabaseServiceEnv } from "@/lib/supabase/env";
import type { IDonateOrder } from "./catalog";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

function normalizeOrder(row: Record<string, unknown>): IDonateOrder {
  return {
    id: String(row.id),
    order_no: Number(row.order_no),
    user_id: String(row.user_id),
    package_id: Number(row.package_id),
    provider: row.provider as IDonateOrder["provider"],
    amount: Number(row.amount),
    currency: row.currency as IDonateOrder["currency"],
    status: row.status as IDonateOrder["status"],
    provider_tx_id: (row.provider_tx_id as string | null) ?? null,
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    created_at: String(row.created_at),
    paid_at: (row.paid_at as string | null) ?? null,
  };
}

export async function getOrder(orderId: string): Promise<IDonateOrder | null> {
  if (!isUuid(orderId)) return null;
  const { data } = await getServiceSupabase().from("donate_orders").select("*").eq("id", orderId).maybeSingle();
  return data ? normalizeOrder(data as Record<string, unknown>) : null;
}

export async function findOrderByTx(provider: IDonateOrder["provider"], txId: string): Promise<IDonateOrder | null> {
  if (!txId) return null;
  const { data } = await getServiceSupabase()
    .from("donate_orders")
    .select("*")
    .eq("provider", provider)
    .eq("provider_tx_id", txId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? normalizeOrder(data as Record<string, unknown>) : null;
}

export async function listOrdersByMeta(provider: IDonateOrder["provider"], fromIso: string, toIso: string): Promise<IDonateOrder[]> {
  const { data } = await getServiceSupabase()
    .from("donate_orders")
    .select("*")
    .eq("provider", provider)
    .gte("created_at", fromIso)
    .lte("created_at", toIso)
    .not("provider_tx_id", "is", null)
    .order("created_at", { ascending: true })
    .limit(1000);
  return (data ?? []).map((row) => normalizeOrder(row as Record<string, unknown>));
}

export async function updateOrder(
  orderId: string,
  patch: { status?: IDonateOrder["status"]; provider_tx_id?: string | null; metadata?: Record<string, unknown> }
): Promise<void> {
  const update: Record<string, unknown> = {};
  if (patch.status) update.status = patch.status;
  if (patch.provider_tx_id !== undefined) update.provider_tx_id = patch.provider_tx_id;
  if (patch.metadata) {
    const current = await getOrder(orderId);
    update.metadata = { ...(current?.metadata ?? {}), ...patch.metadata };
  }
  if (Object.keys(update).length === 0) return;
  const { error } = await getServiceSupabase().from("donate_orders").update(update).eq("id", orderId);
  if (error) throw new Error(error.message);
}

export async function completeOrder(orderId: string, providerTxId: string | null): Promise<{ alreadyPaid: boolean }> {
  const { data, error } = await getServiceSupabase().rpc("complete_donate_order", {
    p_order_id: orderId,
    p_provider_tx_id: providerTxId ?? "",
  });
  if (error) throw new Error(error.message);
  const row = (data ?? {}) as { already_paid?: boolean };
  return { alreadyPaid: Boolean(row.already_paid) };
}

export async function revokeOrder(orderId: string, reason: string): Promise<void> {
  const { error } = await getServiceSupabase().rpc("revoke_donate_order", { p_order_id: orderId, p_reason: reason });
  if (error) throw new Error(error.message);
}

export async function awardSeasonPoints(userId: string, points: number): Promise<void> {
  if (!readSupabaseServiceEnv().isValid || points <= 0) return;
  try {
    const { error } = await getServiceSupabase().rpc("add_season_points", { p_user: userId, p_points: Math.floor(points) });
    if (error && error.code !== "PGRST202" && error.code !== "42883" && error.code !== "42P01") {
      console.error("SEASON_POINTS_ERROR:", error.code, error.message);
    }
  } catch (err) {
    console.error("SEASON_POINTS_EXCEPTION:", err instanceof Error ? err.message : String(err));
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
