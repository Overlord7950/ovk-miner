"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { SlotActionResult } from "@/types/game";
import { MAX_MINER_ID, MERGE_STEP } from "@/lib/game/merge";
import { rpcErrorMessage } from "./rpc-errors";
import { trackPlayerEvent } from "@/lib/progress/track";
import { EXP_REWARDS } from "@/lib/game/progression";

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
  revalidatePath("/office");
  return { success: true, message: "Майнеры объединены!", newUserMinerId: data as string };
}
