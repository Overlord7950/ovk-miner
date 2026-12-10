"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { PurchaseResult, SellMinerResult, SlotActionResult, UpgradeResult, Miner, UserMiner } from "@/types/game";
import { getRackCost } from "@/lib/game/economy";
import { firstRow, isMissingRpc, rpcErrorMessage } from "./rpc-errors";
import { trackPlayerEvent } from "@/lib/progress/track";
import { EXP_REWARDS } from "@/lib/game/progression";
import { formatOVK } from "@/lib/utils";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
import { isShowcaseMiner } from "@/lib/game/showcase";
import type { TRoomUnlockMethod } from "@/lib/game/rooms";
import {
  MAX_RACKS,
  SLOTS_PER_RACK,
  getMinerCapacity,
  getAllActiveSlots,
  getRackCount,
  getRackLayout,
  type IRackLayoutEntry,
  PG_UNIQUE_VIOLATION,
  PLACEMENT_ERROR_MESSAGES,
  validatePlacement,
  type TPlacementMode,
} from "@/lib/game/placement";

async function checkBanStatus(supabase: Awaited<ReturnType<typeof createClient>>, userId: string): Promise<boolean> {
  const { data } = await supabase
    .from("profiles")
    .select("is_banned")
    .eq("id", userId)
    .single();
  return data?.is_banned === true;
}

export async function purchaseMiner(minerId: number): Promise<PurchaseResult> {
  if (!Number.isInteger(minerId) || minerId <= 0) {
    return { success: false, message: "Майнер не найден" };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }
  const { data, error } = await supabase.rpc("buy_miner", { p_miner_id: minerId });
  if (isMissingRpc(error)) return legacyPurchaseMiner(minerId);
  if (error) return { success: false, message: rpcErrorMessage(error, "Ошибка покупки майнера") };
  const row = firstRow<{ new_balance: number | string; user_miner_id: string }>(data);
  if (!row) return { success: false, message: "Ошибка покупки майнера" };
  const { data: userMiner } = await supabase
    .from("user_miners")
    .select("*")
    .eq("id", row.user_miner_id)
    .maybeSingle();
  const { data: miner } = await supabase.from("miners").select("name").eq("id", minerId).maybeSingle();
  revalidatePath("/office");
  revalidatePath("/shop");
  return {
    success: true,
    message: `Куплен ${miner?.name ?? "майнер"}!`,
    newBalance: Number(row.new_balance),
    userMiner: (userMiner ?? undefined) as UserMiner | undefined,
  };
}

async function legacyPurchaseMiner(minerId: number): Promise<PurchaseResult> {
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

  if (miner.is_active === false || !isShowcaseMiner(miner)) {
    return { success: false, message: "Этот майнер сейчас недоступен в магазине" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("balance_ovk, is_banned")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return { success: false, message: "Профиль не найден" };
  }

  if (profile.is_banned) {
    return { success: false, message: "Аккаунт заблокирован" };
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

  await trackPlayerEvent(
    user.id,
    "buy_miner",
    1,
    EXP_REWARDS.buyMinerBase + EXP_REWARDS.buyMinerPerTier * Number(miner.tier ?? 1)
  );
  revalidatePath("/office");
  revalidatePath("/shop");

  return {
    success: true,
    message: `Куплен ${miner.name}!`,
    newBalance,
    userMiner: userMiner as UserMiner,
  };
}

async function applyPlacement(
  userMinerId: string,
  targetSlot: number,
  mode: TPlacementMode
): Promise<SlotActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  if (typeof userMinerId !== "string" || typeof targetSlot !== "number") {
    return { success: false, message: PLACEMENT_ERROR_MESSAGES.invalid_slot };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return { success: false, message: "Профиль не найден" };
  }

  if (profile.is_banned) {
    return { success: false, message: "Аккаунт заблокирован" };
  }

  const { data: owned, error: ownedError } = await supabase
    .from("user_miners")
    .select("id, user_id, miner_id, slot_index, purchased_at")
    .eq("user_id", user.id);

  if (ownedError || !owned) {
    return { success: false, message: "Ошибка загрузки майнеров" };
  }

  const userMiners = owned as UserMiner[];
  const validationError = validatePlacement(
    userMiners,
    userMinerId,
    targetSlot,
    getAllActiveSlots(profile),
    mode
  );

  if (validationError) {
    return { success: false, message: PLACEMENT_ERROR_MESSAGES[validationError] };
  }

  const current = userMiners.find((m) => m.id === userMinerId)!;

  let query = supabase
    .from("user_miners")
    .update({ slot_index: targetSlot })
    .eq("id", userMinerId)
    .eq("user_id", user.id);
  query = current.slot_index === null
    ? query.is("slot_index", null)
    : query.eq("slot_index", current.slot_index);

  const { data: updated, error: updateError } = await query.select("id");

  if (updateError) {
    if (updateError.code === PG_UNIQUE_VIOLATION) {
      return { success: false, message: PLACEMENT_ERROR_MESSAGES.occupied };
    }
    return {
      success: false,
      message: mode === "place" ? "Ошибка размещения майнера" : "Ошибка перемещения майнера",
    };
  }

  if (!updated || updated.length === 0) {
    return { success: false, message: "Данные устарели — обновите страницу" };
  }

  revalidatePath("/office");

  return {
    success: true,
    message: mode === "place" ? "Майнер размещён!" : "Майнер перемещён!",
  };
}

export async function placeMiner(
  userMinerId: string,
  slotIndex: number
): Promise<SlotActionResult> {
  return applyPlacement(userMinerId, slotIndex, "place");
}

export async function moveMiner(
  userMinerId: string,
  targetSlot: number
): Promise<SlotActionResult> {
  return applyPlacement(userMinerId, targetSlot, "move");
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

  if (await checkBanStatus(supabase, user.id)) {
    return { success: false, message: "Аккаунт заблокирован" };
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

export async function sellMiner(userMinerId: string): Promise<SellMinerResult> {
  if (typeof userMinerId !== "string" || !UUID_RE.test(userMinerId)) {
    return { success: false, message: "Некорректный майнер" };
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data, error } = await supabase.rpc("sell_user_miner", {
    p_user_miner_id: userMinerId,
  });

  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") {
      return {
        success: false,
        message: "Продажа ещё не включена на сервере. Выполните supabase/sell-miner-migration.sql",
      };
    }
    return { success: false, message: rpcErrorMessage(error, "Ошибка продажи майнера") };
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    | { sold_amount: number | string; new_balance: number | string; miner_name: string | null; freed_slot: number | null }
    | undefined;

  if (!row) {
    return { success: false, message: "Ошибка продажи майнера" };
  }

  const amount = Number(row.sold_amount);
  const newBalance = Number(row.new_balance);
  await trackPlayerEvent(user.id, "sell", 1, 0);

  revalidatePath("/office");
  revalidatePath("/shop");

  return {
    success: true,
    message: `${row.miner_name ?? "Майнер"} продан за ${formatOVK(amount)} OVK`,
    amount,
    newBalance,
    freedSlot: row.freed_slot ?? null,
  };
}

export async function buyRack(rackItemId: number | null = null, room = 1): Promise<UpgradeResult> {
  if (rackItemId !== null && (!Number.isInteger(rackItemId) || rackItemId <= 0)) {
    return { success: false, message: "Некорректный стеллаж" };
  }
  if (room === 2 || room === 3) return buyRoomRack(rackItemId, room);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }
  const { data, error } = await supabase.rpc("buy_rack", { p_rack_item_id: rackItemId });
  if (isMissingRpc(error)) return legacyBuyRack(rackItemId);
  if (error) return { success: false, message: rpcErrorMessage(error, "Ошибка покупки стеллажа") };
  const row = firstRow<{ new_balance: number | string; new_racks: number; new_slots: number; new_layout: unknown }>(data);
  if (!row) return { success: false, message: "Ошибка покупки стеллажа" };
  revalidatePath("/office");
  revalidatePath("/shop");
  const layout = Array.isArray(row.new_layout) ? (row.new_layout as Array<{ id: number | null; cap: number }>) : undefined;
  return {
    success: true,
    message: `Стеллаж #${row.new_racks} установлен!`,
    newBalance: Number(row.new_balance),
    newRacks: Number(row.new_racks),
    newSlots: Number(row.new_slots),
    newLayout: layout,
  };
}

async function legacyBuyRack(rackItemId: number | null = null): Promise<UpgradeResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return { success: false, message: "Профиль не найден" };
  }

  if (profile.is_banned) {
    return { success: false, message: "Аккаунт заблокирован" };
  }

  if (!("rack_count" in profile)) {
    return {
      success: false,
      message: "Стеллажи ещё не включены на сервере. Выполните supabase/racks-decor-migration.sql",
    };
  }

  const owned = getRackCount(profile);
  if (owned >= MAX_RACKS) {
    return { success: false, message: `Достигнут максимум стеллажей (${MAX_RACKS})` };
  }

  let cost: number | null;
  let entry: IRackLayoutEntry;
  let rackName = "Стеллаж";

  if (rackItemId === null) {
    cost = getRackCost(owned);
    entry = { id: null, cap: SLOTS_PER_RACK };
  } else {
    if (!Number.isInteger(rackItemId) || rackItemId <= 0) {
      return { success: false, message: "Некорректный стеллаж" };
    }
    if (!("rack_layout" in profile)) {
      return {
        success: false,
        message: "Каталог стеллажей не включён. Выполните supabase/admin-catalog-migration.sql",
      };
    }
    const { data: item, error: itemError } = await supabase
      .from("rack_items")
      .select("id, name, capacity, price_ovk")
      .eq("id", rackItemId)
      .maybeSingle();
    if (itemError || !item) {
      return { success: false, message: "Стеллаж не найден в каталоге" };
    }
    cost = Number(item.price_ovk);
    entry = { id: item.id, cap: Number(item.capacity) };
    rackName = item.name;
  }

  if (cost === null || !Number.isFinite(cost)) {
    return { success: false, message: `Достигнут максимум стеллажей (${MAX_RACKS})` };
  }

  const balance = Number(profile.balance_ovk);
  if (balance < cost) {
    return { success: false, message: `Недостаточно OVK. Нужно: ${cost.toFixed(2)}` };
  }

  const newBalance = balance - cost;
  const newRacks = owned + 1;
  const newLayout = [...getRackLayout(profile), entry];
  const newSlots = getMinerCapacity({ rack_count: newRacks, rack_layout: newLayout });

  const update: Record<string, unknown> = {
    balance_ovk: newBalance,
    rack_count: newRacks,
    office_slots: newSlots,
    updated_at: new Date().toISOString(),
  };
  if ("rack_layout" in profile) {
    update.rack_layout = newLayout;
  }

  const { data: updated, error: updateError } = await supabase
    .from("profiles")
    .update(update)
    .eq("id", user.id)
    .eq("rack_count", profile.rack_count)
    .select("id");

  if (updateError) {
    return { success: false, message: "Ошибка покупки стеллажа" };
  }

  if (!updated || updated.length === 0) {
    return { success: false, message: "Данные устарели — обновите страницу" };
  }

  revalidatePath("/office");
  revalidatePath("/shop");

  return {
    success: true,
    message: `${rackName} #${newRacks} установлен!`,
    newBalance,
    newRacks,
    newSlots,
    newLayout,
  };
}

export async function changeUsername(
  newUsername: string
): Promise<SlotActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  const trimmed = newUsername.trim();
  if (trimmed.length < 3 || trimmed.length > 20) {
    return { success: false, message: "Имя должно быть от 3 до 20 символов" };
  }

  if (!/^[a-zA-Z0-9_а-яА-ЯёЁ]+$/.test(trimmed)) {
    return { success: false, message: "Имя может содержать только буквы, цифры и _" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("free_name_change_used, is_banned")
    .eq("id", user.id)
    .single();

  if (profileError && profileError.code === "PGRST116") {
    const { error: insertError } = await supabase
      .from("profiles")
      .insert({
        id: user.id,
        username: trimmed,
        free_name_change_used: true,
        balance_ovk: 1.0,
        office_slots: 6,
        updated_at: new Date().toISOString(),
      });

    if (insertError) {
      return { success: false, message: `Ошибка создания профиля: ${insertError.message}` };
    }

    revalidatePath("/office");
    return { success: true, message: "Имя успешно установлено!" };
  }

  if (profileError) {
    return { success: false, message: `Ошибка загрузки профиля: ${profileError.message}` };
  }

  if (!profile) {
    return { success: false, message: "Данные профиля не получены" };
  }

  if (profile.is_banned) {
    return { success: false, message: "Аккаунт заблокирован" };
  }

  if (profile.free_name_change_used) {
    return { success: false, message: "Бесплатная смена имени уже использована" };
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({
      username: trimmed,
      free_name_change_used: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (updateError) {
    return { success: false, message: `Ошибка обновления имени: ${updateError.message}` };
  }

  revalidatePath("/office");

  return { success: true, message: "Имя успешно изменено!" };
}

export async function switchRoom(
  roomNumber: number
): Promise<SlotActionResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  if (roomNumber < 1 || roomNumber > 3) {
    return { success: false, message: "Неверный номер комнаты" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("player_level, room_2_unlocked, room_3_unlocked, is_banned")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return { success: false, message: "Профиль не найден" };
  }

  if (profile.is_banned) {
    return { success: false, message: "Аккаунт заблокирован" };
  }

  if (roomNumber === 2 && !profile.room_2_unlocked) {
    return { success: false, message: "Комната 2 не разблокирована" };
  }

  if (roomNumber === 3 && !profile.room_3_unlocked) {
    return { success: false, message: "Комната 3 не разблокирована" };
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({
      current_room: roomNumber,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (updateError) {
    return { success: false, message: "Ошибка переключения комнаты" };
  }

  revalidatePath("/office");

  return { success: true, message: `Вы в комнате ${roomNumber}` };
}

export async function unlockRoom(
  roomNumber: number,
  method: TRoomUnlockMethod = "level"
): Promise<UpgradeResult & { newGems?: number }> {
  if (roomNumber !== 2 && roomNumber !== 3) {
    return { success: false, message: "Неверный номер комнаты" };
  }
  if (method !== "level" && method !== "ovk" && method !== "gems") {
    return { success: false, message: "Неверный способ разблокировки" };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }
  const { data, error } = await supabase.rpc("unlock_room_v2", { p_room: roomNumber, p_method: method });
  if (isMissingRpc(error)) {
    if (method === "gems") {
      return { success: false, message: "Открытие за Gems не включено. Выполните supabase/growth-migration.sql" };
    }
    const old = await supabase.rpc("unlock_room", { p_room: roomNumber });
    if (isMissingRpc(old.error)) return legacyUnlockRoom(roomNumber);
    if (old.error) return { success: false, message: rpcErrorMessage(old.error, "Ошибка разблокировки комнаты") };
    const oldRow = firstRow<{ new_balance: number | string }>(old.data);
    revalidatePath("/office");
    return {
      success: true,
      message: `Комната ${roomNumber} разблокирована!`,
      newBalance: oldRow ? Number(oldRow.new_balance) : undefined,
    };
  }
  if (error) return { success: false, message: rpcErrorMessage(error, "Ошибка разблокировки комнаты") };
  const row = (data ?? {}) as { new_balance?: number | string; new_gems?: number | string };
  revalidatePath("/office");
  return {
    success: true,
    message: `Комната ${roomNumber} разблокирована!`,
    newBalance: row.new_balance !== undefined ? Number(row.new_balance) : undefined,
    newGems: row.new_gems !== undefined ? Number(row.new_gems) : undefined,
  };
}

async function legacyUnlockRoom(
  roomNumber: number
): Promise<UpgradeResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }

  if (roomNumber !== 2 && roomNumber !== 3) {
    return { success: false, message: "Неверный номер комнаты" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("player_level, room_2_unlocked, room_3_unlocked, balance_ovk, is_banned")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return { success: false, message: "Профиль не найден" };
  }

  if (profile.is_banned) {
    return { success: false, message: "Аккаунт заблокирован" };
  }

  const requiredLevel = roomNumber === 2 ? 50 : 100;
  const roomCost = roomNumber === 2 ? 50000 : 500000;

  if (profile.player_level < requiredLevel) {
    return { success: false, message: `Нужен уровень ${requiredLevel}` };
  }

  if (roomNumber === 2 && profile.room_2_unlocked) {
    return { success: false, message: "Комната 2 уже разблокирована" };
  }

  if (roomNumber === 3 && profile.room_3_unlocked) {
    return { success: false, message: "Комната 3 уже разблокирована" };
  }

  if (profile.balance_ovk < roomCost) {
    return { success: false, message: `Недостаточно OVK. Нужно: ${roomCost.toLocaleString()}` };
  }

  const newBalance = profile.balance_ovk - roomCost;
  const updateData: Record<string, unknown> = {
    balance_ovk: newBalance,
    current_room: roomNumber,
    updated_at: new Date().toISOString(),
  };

  if (roomNumber === 2) {
    updateData.room_2_unlocked = true;
  } else {
    updateData.room_3_unlocked = true;
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update(updateData)
    .eq("id", user.id);

  if (updateError) {
    return { success: false, message: "Ошибка разблокировки комнаты" };
  }

  revalidatePath("/office");

  return {
    success: true,
    message: `Комната ${roomNumber} разблокирована!`,
    newBalance,
  };
}

async function buyRoomRack(rackItemId: number | null, room: number): Promise<UpgradeResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { success: false, message: "Необходимо войти в аккаунт" };
  }
  const { data, error } = await supabase.rpc("buy_room_rack", { p_rack_item_id: rackItemId, p_room: room });
  if (isMissingRpc(error)) {
    return { success: false, message: "Стеллажи комнат 2 и 3 не включены. Выполните supabase/rooms-social-migration.sql" };
  }
  if (error) return { success: false, message: rpcErrorMessage(error, "Ошибка покупки стеллажа") };
  const row = firstRow<{ new_balance: number | string; new_racks: number; new_slots: number; new_layout: unknown }>(data);
  if (!row) return { success: false, message: "Ошибка покупки стеллажа" };
  revalidatePath("/office");
  const layout = Array.isArray(row.new_layout) ? (row.new_layout as Array<{ id: number | null; cap: number }>) : undefined;
  return {
    success: true,
    message: `Комната ${room}: стеллаж #${row.new_racks} установлен!`,
    newBalance: Number(row.new_balance),
    newRacks: Number(row.new_racks),
    newSlots: Number(row.new_slots),
    newLayout: layout,
  };
}
