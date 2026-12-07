"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { GeneratorPurchaseResult, SlotActionResult, UpgradeResult, Generator, UserGenerator } from "@/types/game";
import { getGeneratorSlotUpgradeCost } from "@/lib/game/economy";
import { trackPlayerEvent } from "@/lib/progress/track";
import { EXP_REWARDS } from "@/lib/game/progression";
import { firstRow, isMissingRpc, rpcErrorMessage } from "./rpc-errors";

async function rpcBuyGenerator(generatorId: number, slot: number | null): Promise<GeneratorPurchaseResult | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }
  const { data, error } = await supabase.rpc("buy_generator", { p_generator_id: generatorId, p_slot: slot });
  if (isMissingRpc(error)) return null;
  if (error) return { success: false, message: rpcErrorMessage(error, "Ошибка установки генератора") };
  const row = firstRow<{ new_balance: number | string; user_generator_id: string }>(data);
  if (!row) return { success: false, message: "Ошибка установки генератора" };
  const [{ data: userGenerator }, { data: generator }] = await Promise.all([
    supabase.from("user_generators").select("*").eq("id", row.user_generator_id).maybeSingle(),
    supabase.from("generators").select("name").eq("id", generatorId).maybeSingle(),
  ]);
  revalidatePath("/office");
  return {
    success: true,
    message: `Установлен ${generator?.name ?? "генератор"}!`,
    newBalance: Number(row.new_balance),
    userGenerator: (userGenerator ?? undefined) as UserGenerator | undefined,
  };
}

export async function purchaseGenerator(generatorId: number): Promise<GeneratorPurchaseResult> {
  if (!Number.isInteger(generatorId) || generatorId <= 0) {
    return { success: false, message: "Генератор не найден" };
  }
  const viaRpc = await rpcBuyGenerator(generatorId, null);
  if (viaRpc) return viaRpc;
  return legacyPurchaseGenerator(generatorId);
}

async function legacyPurchaseGenerator(generatorId: number): Promise<GeneratorPurchaseResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data: generator, error: generatorError } = await supabase
    .from("generators")
    .select("*")
    .eq("id", generatorId)
    .single();

  if (generatorError || !generator) {
    return { success: false, message: "Генератор не найден" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("balance_ovk, unlocked_gen_slots, is_banned")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return { success: false, message: "Профиль не найден" };
  }

  if (profile.is_banned) {
    return { success: false, message: "Аккаунт заблокирован" };
  }

  if (profile.balance_ovk < generator.price_ovk) {
    return {
      success: false,
      message: `Недостаточно OVK. Нужно: ${generator.price_ovk.toFixed(2)}, есть: ${profile.balance_ovk.toFixed(2)}`,
    };
  }

  const { data: existingGenerators } = await supabase
    .from("user_generators")
    .select("slot_index")
    .eq("user_id", user.id);

  const usedSlots = new Set((existingGenerators || []).map((g) => g.slot_index));
  let availableSlot: number | null = null;

  for (let i = 1; i <= profile.unlocked_gen_slots; i++) {
    if (!usedSlots.has(i)) {
      availableSlot = i;
      break;
    }
  }

  if (availableSlot === null) {
    return { success: false, message: "Нет свободных слотов для генератора" };
  }

  const newBalance = profile.balance_ovk - generator.price_ovk;

  const { error: updateError } = await supabase
    .from("profiles")
    .update({
      balance_ovk: newBalance,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (updateError) {
    return { success: false, message: "Ошибка обновления баланса" };
  }

  const { data: userGenerator, error: insertError } = await supabase
    .from("user_generators")
    .insert({
      user_id: user.id,
      generator_id: generatorId,
      slot_index: availableSlot,
    })
    .select("*")
    .single();

  if (insertError) {
    await supabase
      .from("profiles")
      .update({ balance_ovk: profile.balance_ovk })
      .eq("id", user.id);

    return { success: false, message: "Ошибка установки генератора" };
  }

  await trackPlayerEvent(user.id, "buy_generator", 1, EXP_REWARDS.buyGenerator);
  revalidatePath("/office");

  return {
    success: true,
    message: `Куплен и установлен ${generator.name}!`,
    newBalance,
    userGenerator: userGenerator as UserGenerator,
  };
}

export async function replaceGenerator(
  slotIndex: number,
  newGeneratorId: number
): Promise<GeneratorPurchaseResult> {
  if (!Number.isInteger(slotIndex) || slotIndex < 1 || slotIndex > 4) {
    return { success: false, message: "Неверный индекс слота" };
  }
  if (!Number.isInteger(newGeneratorId) || newGeneratorId <= 0) {
    return { success: false, message: "Генератор не найден" };
  }
  const viaRpc = await rpcBuyGenerator(newGeneratorId, slotIndex);
  if (viaRpc) return viaRpc;
  return legacyReplaceGenerator(slotIndex, newGeneratorId);
}

async function legacyReplaceGenerator(
  slotIndex: number,
  newGeneratorId: number
): Promise<GeneratorPurchaseResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  if (slotIndex < 1 || slotIndex > 4) {
    return { success: false, message: "Неверный индекс слота" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("balance_ovk, unlocked_gen_slots, is_banned")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return { success: false, message: "Профиль не найден" };
  }

  if (profile.is_banned) {
    return { success: false, message: "Аккаунт заблокирован" };
  }

  if (slotIndex > profile.unlocked_gen_slots) {
    return { success: false, message: "Слот не разблокирован" };
  }

  const { data: newGenerator, error: genError } = await supabase
    .from("generators")
    .select("*")
    .eq("id", newGeneratorId)
    .single();

  if (genError || !newGenerator) {
    return { success: false, message: "Генератор не найден" };
  }

  if (profile.balance_ovk < newGenerator.price_ovk) {
    return {
      success: false,
      message: `Недостаточно OVK. Нужно: ${newGenerator.price_ovk.toFixed(2)}`,
    };
  }

  const { data: existingGen } = await supabase
    .from("user_generators")
    .select("id, generator_id")
    .eq("user_id", user.id)
    .eq("slot_index", slotIndex)
    .single();

  const newBalance = profile.balance_ovk - newGenerator.price_ovk;

  const { error: updateBalanceError } = await supabase
    .from("profiles")
    .update({
      balance_ovk: newBalance,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (updateBalanceError) {
    return { success: false, message: "Ошибка обновления баланса" };
  }

  if (existingGen) {
    const { error: deleteError } = await supabase
      .from("user_generators")
      .delete()
      .eq("id", existingGen.id);

    if (deleteError) {
      await supabase
        .from("profiles")
        .update({ balance_ovk: profile.balance_ovk })
        .eq("id", user.id);
      return { success: false, message: "Ошибка замены генератора" };
    }
  }

  const { data: userGenerator, error: insertError } = await supabase
    .from("user_generators")
    .insert({
      user_id: user.id,
      generator_id: newGeneratorId,
      slot_index: slotIndex,
    })
    .select("*")
    .single();

  if (insertError) {
    await supabase
      .from("profiles")
      .update({ balance_ovk: profile.balance_ovk })
      .eq("id", user.id);
    return { success: false, message: "Ошибка установки генератора" };
  }

  await trackPlayerEvent(user.id, "buy_generator", 1, EXP_REWARDS.buyGenerator);
  revalidatePath("/office");

  return {
    success: true,
    message: `Установлен ${newGenerator.name}!`,
    newBalance,
    userGenerator: userGenerator as UserGenerator,
  };
}

export async function upgradeGeneratorSlots(): Promise<UpgradeResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }
  const { data, error } = await supabase.rpc("unlock_gen_slot");
  if (isMissingRpc(error)) return legacyUpgradeGeneratorSlots();
  if (error) return { success: false, message: rpcErrorMessage(error, "Ошибка обновления профиля") };
  const row = firstRow<{ new_balance: number | string; new_gen_slots: number }>(data);
  if (!row) return { success: false, message: "Ошибка обновления профиля" };
  revalidatePath("/office");
  return {
    success: true,
    message: `Разблокирован слот генератора ${row.new_gen_slots}!`,
    newBalance: Number(row.new_balance),
    newGenSlots: Number(row.new_gen_slots),
  };
}

async function legacyUpgradeGeneratorSlots(): Promise<UpgradeResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("balance_ovk, unlocked_gen_slots, is_banned")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return { success: false, message: "Профиль не найден" };
  }

  if (profile.is_banned) {
    return { success: false, message: "Аккаунт заблокирован" };
  }

  if (profile.unlocked_gen_slots >= 4) {
    return { success: false, message: "Достигнут максимум слотов генераторов (4)" };
  }

  const upgradeCost = getGeneratorSlotUpgradeCost(profile.unlocked_gen_slots);

  if (profile.balance_ovk < upgradeCost) {
    return {
      success: false,
      message: `Недостаточно OVK. Нужно: ${upgradeCost.toFixed(2)}`,
    };
  }

  const newBalance = profile.balance_ovk - upgradeCost;
  const newGenSlots = profile.unlocked_gen_slots + 1;

  const { error: updateError } = await supabase
    .from("profiles")
    .update({
      balance_ovk: newBalance,
      unlocked_gen_slots: newGenSlots,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (updateError) {
    return { success: false, message: "Ошибка обновления профиля" };
  }

  revalidatePath("/office");

  return {
    success: true,
    message: `Разблокирован слот генератора ${newGenSlots}!`,
    newBalance,
    newGenSlots,
  };
}
