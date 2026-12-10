"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { SlotActionResult } from "@/types/game";
import { rpcErrorMessage } from "./rpc-errors";

const KEY_RE = /^[a-z0-9_]{1,40}$/;

export async function buyDecor(
  key: string
): Promise<SlotActionResult & { newBalance?: number }> {
  if (!KEY_RE.test(key)) {
    return { success: false, message: "Предмет не найден" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data, error } = await supabase.rpc("buy_decor", { p_key: key });
  if (error || data === null || data === undefined) {
    return { success: false, message: rpcErrorMessage(error, "Ошибка покупки") };
  }

  revalidatePath("/office");
  revalidatePath("/shop");
  return { success: true, message: "Куплено и установлено!", newBalance: Number(data) };
}

export async function setDecorEquipped(
  key: string,
  equipped: boolean,
  room?: number
): Promise<SlotActionResult> {
  if (room !== undefined && ![1, 2, 3].includes(room)) {
    return { success: false, message: "Неверная комната" };
  }
  if (!KEY_RE.test(key)) {
    return { success: false, message: "Предмет не найден" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  let { error } = await supabase.rpc("set_decor_in_room", {
    p_key: key,
    p_equipped: equipped,
    p_room: room ?? 1,
  });
  if (error && (error.code === "PGRST202" || error.code === "42883")) {
    ({ error } = await supabase.rpc("set_decor_equipped", { p_key: key, p_equipped: equipped }));
  }
  if (error) {
    return { success: false, message: rpcErrorMessage(error, "Ошибка изменения декора") };
  }

  revalidatePath("/office");
  return { success: true, message: equipped ? `Установлено в комнате ${room ?? 1}` : "Убрано на склад" };
}
