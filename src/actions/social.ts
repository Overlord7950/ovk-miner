"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isMissingRpc, rpcErrorMessage } from "./rpc-errors";
import { SOCIAL_MIGRATION, isSocialPlatform, type ISocialMission } from "@/lib/game/social";

export interface ISocialClaimResult {
  success: boolean;
  message: string;
  newBalance?: number;
  newGems?: number;
  ovk?: number;
  gems?: number;
  passExp?: number;
}

function validId(id: number): boolean {
  return Number.isInteger(id) && id > 0;
}

export async function getSocialMissions(): Promise<{ missions: ISocialMission[]; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { missions: [], error: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("get_social_missions");
  if (isMissingRpc(error)) return { missions: [], error: SOCIAL_MIGRATION };
  if (error) return { missions: [], error: rpcErrorMessage(error, "Не удалось загрузить задания") };
  const rows = (Array.isArray(data) ? data : []) as Record<string, unknown>[];
  return {
    missions: rows.map((r) => ({
      id: Number(r.id),
      title: String(r.title ?? ""),
      description: String(r.description ?? ""),
      platform: isSocialPlatform(r.platform) ? r.platform : "other",
      url: String(r.url ?? ""),
      rewardOvk: Number(r.reward_ovk ?? 0),
      rewardGems: Number(r.reward_gems ?? 0),
      rewardPassExp: Number(r.reward_pass_exp ?? 0),
      openedAt: (r.opened_at as string | null) ?? null,
      claimedAt: (r.claimed_at as string | null) ?? null,
    })),
  };
}

export async function openSocialMission(id: number): Promise<{ success: boolean; message: string; openedAt?: string }> {
  if (!validId(id)) return { success: false, message: "Задание не найдено" };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("open_social_mission", { p_id: id });
  if (isMissingRpc(error)) return { success: false, message: SOCIAL_MIGRATION };
  if (error) return { success: false, message: rpcErrorMessage(error, "Не удалось отметить задание") };
  return { success: true, message: "Задание открыто", openedAt: typeof data === "string" ? data : new Date().toISOString() };
}

export async function claimSocialMission(id: number): Promise<ISocialClaimResult> {
  if (!validId(id)) return { success: false, message: "Задание не найдено" };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, message: "Необходимо войти в аккаунт" };
  const { data, error } = await supabase.rpc("claim_social_mission", { p_id: id });
  if (isMissingRpc(error)) return { success: false, message: SOCIAL_MIGRATION };
  if (error) return { success: false, message: rpcErrorMessage(error, "Не удалось получить награду") };
  const row = (data ?? {}) as Record<string, unknown>;
  const ovk = Number(row.ovk ?? 0);
  const gems = Number(row.gems ?? 0);
  const passExp = Number(row.pass_exp ?? 0);
  const parts = [
    ovk > 0 ? `+${ovk} OVK` : "",
    gems > 0 ? `+${gems} Gems` : "",
    passExp > 0 ? `+${passExp} Pass EXP` : "",
  ].filter(Boolean);
  revalidatePath("/missions");
  return {
    success: true,
    message: parts.length > 0 ? `Награда получена: ${parts.join(" · ")}` : "Задание выполнено",
    newBalance: row.new_balance === undefined ? undefined : Number(row.new_balance),
    newGems: row.new_gems === undefined ? undefined : Number(row.new_gems),
    ovk,
    gems,
    passExp,
  };
}
