"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { SlotActionResult } from "@/types/game";
import { MAX_MINER_ID, MERGE_DONORS, MERGE_STEP } from "@/lib/game/merge";
import { rpcErrorMessage } from "./rpc-errors";
import { trackPlayerEvent } from "@/lib/progress/track";
import { EXP_REWARDS } from "@/lib/game/progression";
import { awardSeasonPoints } from "@/lib/donate/server";
import { SEASON_POINTS } from "@/lib/donate/catalog";

export async function mergeMiners(
  minerId: number
): Promise<SlotActionResult & { newUserMinerId?: string }> {
  if (!Number.isInteger(minerId) || minerId < 1 || minerId + MERGE_STEP > MAX_MINER_ID) {
    return { success: false, message: "Этот майнер нельзя объединить" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data, error } = await supabase.rpc("merge_miners", { p_miner_id: minerId });
  if (error || !data) {
    return { success: false, message: rpcErrorMessage(error, "Ошибка слияния майнеров") };
  }

  await trackPlayerEvent(user.id, "merge", 1, EXP_REWARDS.merge);
  await awardSeasonPoints(user.id, SEASON_POINTS.merge);
  revalidatePath("/office");
  return { success: true, message: "Майнеры объединены!", newUserMinerId: data as string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface IMergeIntoResult extends SlotActionResult {
  mainId?: string;
  newMinerId?: number;
  slotIndex?: number | null;
  exp?: number;
  level?: number;
  newParts?: number;
  partsSpent?: number;
  passExp?: number;
}

export async function mergeIntoMiner(mainId: string, donorIds: string[]): Promise<IMergeIntoResult> {
  if (!UUID_RE.test(mainId) || !Array.isArray(donorIds) || donorIds.length !== MERGE_DONORS) {
    return { success: false, message: "Для слияния нужно ровно 2 донора" };
  }
  if (!donorIds.every((id) => UUID_RE.test(id))) {
    return { success: false, message: "Некорректный донор" };
  }
  if (new Set(donorIds).size !== donorIds.length) {
    return { success: false, message: "Доноры должны быть разными майнерами" };
  }
  if (donorIds.includes(mainId)) {
    return { success: false, message: "Основной майнер не может быть донором" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data, error } = await supabase.rpc("merge_into_miner", {
    p_main_id: mainId,
    p_donor_ids: donorIds,
  });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") {
      return { success: false, message: "Слияние не включено на сервере. Выполните supabase/growth-migration.sql" };
    }
    return { success: false, message: rpcErrorMessage(error, "Ошибка слияния майнеров") };
  }
  const row = (Array.isArray(data) ? data[0] : data) as
    | { main_id: string; new_miner_id: number; slot_index: number | null; new_exp: number; new_level: number; new_parts?: number | null; parts_spent?: number | null }
    | undefined;
  if (!row) {
    return { success: false, message: "Ошибка слияния майнеров" };
  }

  const passAwarded = await awardSeasonPoints(user.id, SEASON_POINTS.merge);
  const partsSpent = row.parts_spent === null || row.parts_spent === undefined ? undefined : Number(row.parts_spent);
  revalidatePath("/office");
  return {
    success: true,
    message: `Слияние выполнено!${partsSpent ? ` · −${partsSpent} деталей` : ""}${passAwarded ? ` · +${SEASON_POINTS.merge} Pass EXP` : ""}`,
    mainId: row.main_id,
    newMinerId: Number(row.new_miner_id),
    slotIndex: row.slot_index === null ? null : Number(row.slot_index),
    exp: Number(row.new_exp),
    level: Number(row.new_level),
    newParts: row.new_parts === null || row.new_parts === undefined ? undefined : Number(row.new_parts),
    partsSpent,
    passExp: passAwarded ? SEASON_POINTS.merge : 0,
  };
}
