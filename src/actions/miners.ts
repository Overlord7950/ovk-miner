"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { PurchaseResult, SlotActionResult, UpgradeResult, Miner, UserMiner } from "@/types/game";
import { getSlotUpgradeCost, getPowerUpgradeCost, getPowerUpgradeAmount } from "@/lib/game/economy";

export async function purchaseMiner(minerId: number): Promise<PurchaseResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data: miner, error: minerError } = await supabase
    .from("miners")
    .select("*")
    .eq("id", minerId)
    .single();

  if (minerError || !miner) {
    return { success: false, message: "Майнер не найден" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("balance_ovk")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return { success: false, message: "Профиль не найден" };
  }

  if (profile.balance_ovk < miner.price_ovk) {
    return {
      success: false,
      message: `Недостаточно OVK. Нужно: ${miner.price_ovk.toFixed(2)}, есть: ${profile.balance_ovk.toFixed(2)}`,
    };
  }

  const newBalance = profile.balance_ovk - miner.price_ovk;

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

  const { data: userMiner, error: insertError } = await supabase
    .from("user_miners")
    .insert({
      user_id: user.id,
      miner_id: minerId,
      slot_index: null,
    })
    .select("*")
    .single();

  if (insertError) {
    await supabase
      .from("profiles")
      .update({ balance_ovk: profile.balance_ovk })
      .eq("id", user.id);

    return { success: false, message: "Ошибка создания майнера" };
  }

  revalidatePath("/office");
  revalidatePath("/shop");

  return {
    success: true,
    message: `Куплен ${miner.name}!`,
    newBalance,
    userMiner: userMiner as UserMiner,
  };
}

export async function placeMiner(
  userMinerId: string,
  slotIndex: number
): Promise<SlotActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data: existingMiner } = await supabase
    .from("user_miners")
    .select("id")
    .eq("user_id", user.id)
    .eq("slot_index", slotIndex)
    .single();

  if (existingMiner) {
    return { success: false, message: "Слот уже занят" };
  }

  const { data: userMiner, error: findError } = await supabase
    .from("user_miners")
    .select("*")
    .eq("id", userMinerId)
    .eq("user_id", user.id)
    .single();

  if (findError || !userMiner) {
    return { success: false, message: "Майнер не найден" };
  }

  if (userMiner.slot_index !== null) {
    return { success: false, message: "Майнер уже размещён" };
  }

  const { error: updateError } = await supabase
    .from("user_miners")
    .update({ slot_index: slotIndex })
    .eq("id", userMinerId);

  if (updateError) {
    return { success: false, message: "Ошибка размещения майнера" };
  }

  revalidatePath("/office");

  return { success: true, message: "Майнер размещён!" };
}

export async function removeMiner(
  userMinerId: string
): Promise<SlotActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data: userMiner, error: findError } = await supabase
    .from("user_miners")
    .select("*")
    .eq("id", userMinerId)
    .eq("user_id", user.id)
    .single();

  if (findError || !userMiner) {
    return { success: false, message: "Майнер не найден" };
  }

  if (userMiner.slot_index === null) {
    return { success: false, message: "Майнер уже в инвентаре" };
  }

  const { error: updateError } = await supabase
    .from("user_miners")
    .update({ slot_index: null })
    .eq("id", userMinerId);

  if (updateError) {
    return { success: false, message: "Ошибка снятия майнера" };
  }

  revalidatePath("/office");

  return { success: true, message: "Майнер убран в инвентарь" };
}

export async function sellMiner(
  userMinerId: string
): Promise<SlotActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data: userMiner, error: findError } = await supabase
    .from("user_miners")
    .select("*, miner:miners(*)")
    .eq("id", userMinerId)
    .eq("user_id", user.id)
    .single();

  if (findError || !userMiner) {
    return { success: false, message: "Майнер не найден" };
  }

  const sellPrice = (userMiner.miner as Miner).price_ovk * 0.5;

  await supabase.rpc("sync_player_state", {
    p_user_id: user.id,
  });

  const { data: profile } = await supabase
    .from("profiles")
    .select("balance_ovk")
    .eq("id", user.id)
    .single();

  if (!profile) {
    return { success: false, message: "Профиль не найден" };
  }

  await supabase
    .from("profiles")
    .update({
      balance_ovk: profile.balance_ovk + sellPrice,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  const { error: deleteError } = await supabase
    .from("user_miners")
    .delete()
    .eq("id", userMinerId);

  if (deleteError) {
    return { success: false, message: "Ошибка продажи майнера" };
  }

  revalidatePath("/office");
  revalidatePath("/shop");

  return { success: true, message: `Продано за ${sellPrice.toFixed(2)} OVK` };
}

export async function upgradeOfficeSlots(): Promise<UpgradeResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("balance_ovk, office_slots")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return { success: false, message: "Профиль не найден" };
  }

  const upgradeCost = getSlotUpgradeCost(profile.office_slots);

  if (profile.balance_ovk < upgradeCost) {
    return {
      success: false,
      message: `Недостаточно OVK. Нужно: ${upgradeCost.toFixed(2)}`,
    };
  }

  if (profile.office_slots >= 24) {
    return { success: false, message: "Достигнут максимум слотов (24)" };
  }

  const newBalance = profile.balance_ovk - upgradeCost;
  const newSlots = profile.office_slots + 1;

  const { error: updateError } = await supabase
    .from("profiles")
    .update({
      balance_ovk: newBalance,
      office_slots: newSlots,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (updateError) {
    return { success: false, message: "Ошибка обновления профиля" };
  }

  revalidatePath("/office");

  return {
    success: true,
    message: `Добавлен слот ${newSlots}!`,
    newBalance,
    newSlots,
  };
}

export async function upgradeOfficePower(): Promise<UpgradeResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("balance_ovk, max_power_watts")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return { success: false, message: "Профиль не найден" };
  }

  const upgradeCost = getPowerUpgradeCost(profile.max_power_watts);
  const powerIncrease = getPowerUpgradeAmount();

  if (profile.balance_ovk < upgradeCost) {
    return {
      success: false,
      message: `Недостаточно OVK. Нужно: ${upgradeCost.toFixed(2)}`,
    };
  }

  if (profile.max_power_watts >= 10000) {
    return { success: false, message: "Достигнут максимум мощности (10kW)" };
  }

  const newBalance = profile.balance_ovk - upgradeCost;
  const newMaxPower = profile.max_power_watts + powerIncrease;

  const { error: updateError } = await supabase
    .from("profiles")
    .update({
      balance_ovk: newBalance,
      max_power_watts: newMaxPower,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (updateError) {
    return { success: false, message: "Ошибка обновления профиля" };
  }

  revalidatePath("/office");

  return {
    success: true,
    message: `Мощность увеличена до ${newMaxPower}W!`,
    newBalance,
    newMaxPower,
  };
}

export async function syncBalance(currentBalance: number): Promise<void> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return;

  await supabase
    .from("profiles")
    .update({
      balance_ovk: currentBalance,
      last_sync_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);
}
