import type { Miner, UserMiner } from "@/types/game";
import { distributePower } from "./economy";

/**
 * Раскладка офиса и правила размещения майнеров.
 * Общий модуль для клиента (подсветка, превью) и Server Actions (валидация),
 * чтобы правила не расходились.
 */

/** Полка в комнате: 3 яруса по 2 слота */
export const SHELF_TIERS = 3;
export const SLOTS_PER_TIER = 2;
export const SHELF_SLOTS = SHELF_TIERS * SLOTS_PER_TIER;
export const SLOTS_PER_RACK = SHELF_SLOTS;
export const STARTER_RACKS = 1;
export const MAX_RACKS = 4;
export const MAX_OFFICE_SLOTS = MAX_RACKS * SLOTS_PER_RACK;

export interface IRackOwner {
  rack_count?: number | null;
  office_slots?: number | null;
}

export function getRackCount(owner: IRackOwner | null | undefined): number {
  if (!owner) return STARTER_RACKS;
  const raw = Number(owner.rack_count);
  if (Number.isFinite(raw) && raw >= 1) return Math.min(Math.floor(raw), MAX_RACKS);
  const legacy = Number(owner.office_slots);
  if (Number.isFinite(legacy) && legacy > 0) {
    return Math.min(Math.max(STARTER_RACKS, Math.ceil(legacy / SLOTS_PER_RACK)), MAX_RACKS);
  }
  return STARTER_RACKS;
}

export function getMinerCapacity(owner: IRackOwner | null | undefined): number {
  return getRackCount(owner) * SLOTS_PER_RACK;
}

export function getRackIndex(slotIndex: number): number {
  return Math.floor(slotIndex / SLOTS_PER_RACK);
}

/** Зона слота: полка в 2D-комнате или серверная стойка-расширение под ней */
export type TSlotZone = "shelf" | "rack";

export function getSlotZone(slotIndex: number): TSlotZone {
  return slotIndex < SHELF_SLOTS ? "shelf" : "rack";
}

/** Сколько слотов реально доступно игроку (с учётом жёсткого лимита) */
export function getUsableSlotCount(officeSlots: number): number {
  if (!Number.isFinite(officeSlots)) return 0;
  return Math.max(0, Math.min(Math.floor(officeSlots), MAX_OFFICE_SLOTS));
}

/** Слот — целое число в пределах [0, доступные слоты) */
export function isSlotInBounds(slotIndex: number, officeSlots: number): boolean {
  return (
    Number.isInteger(slotIndex) &&
    slotIndex >= 0 &&
    slotIndex < getUsableSlotCount(officeSlots)
  );
}

export type TPlacementMode = "place" | "move";

export type TPlacementError =
  | "invalid_slot"
  | "out_of_bounds"
  | "not_found"
  | "already_placed"
  | "not_placed"
  | "same_slot"
  | "occupied";

export const PLACEMENT_ERROR_MESSAGES: Record<TPlacementError, string> = {
  invalid_slot: "Некорректный слот",
  out_of_bounds: "Слот недоступен — купите стеллаж в магазине",
  not_found: "Майнер не найден",
  already_placed: "Майнер уже размещён",
  not_placed: "Майнер не установлен в офисе",
  same_slot: "Майнер уже стоит в этом слоте",
  occupied: "Слот уже занят",
};

/**
 * Проверка размещения:
 * - place: майнер из инвентаря → пустой слот;
 * - move: установленный майнер → другой пустой слот.
 * Возвращает код ошибки или null, если размещение допустимо.
 */
export function validatePlacement(
  userMiners: UserMiner[],
  userMinerId: string,
  targetSlot: number,
  officeSlots: number,
  mode: TPlacementMode
): TPlacementError | null {
  if (!Number.isInteger(targetSlot) || targetSlot < 0) return "invalid_slot";
  if (!isSlotInBounds(targetSlot, officeSlots)) return "out_of_bounds";

  const um = userMiners.find((m) => m.id === userMinerId);
  if (!um) return "not_found";

  if (mode === "place" && um.slot_index !== null) return "already_placed";
  if (mode === "move") {
    if (um.slot_index === null) return "not_placed";
    if (um.slot_index === targetSlot) return "same_slot";
  }

  const occupied = userMiners.some((m) => m.id !== userMinerId && m.slot_index === targetSlot);
  if (occupied) return "occupied";

  return null;
}

/** Пустые доступные слоты — подсвечиваются как зоны для установки */
export function getFreeSlots(userMiners: UserMiner[], officeSlots: number): number[] {
  const used = new Set(
    userMiners.filter((m) => m.slot_index !== null).map((m) => m.slot_index as number)
  );
  const free: number[] = [];
  for (let i = 0; i < getUsableSlotCount(officeSlots); i++) {
    if (!used.has(i)) free.push(i);
  }
  return free;
}

export interface IPlacementPreview {
  /** Получит ли майнер питание в целевом слоте */
  willBePowered: boolean;
  /** Майнеры, которые сейчас работают, но потеряют питание после размещения */
  unpoweredIds: string[];
}

/**
 * Превью энергобаланса: питание раздаётся по порядку слотов (distributePower),
 * поэтому установка в ранний слот может «выбить» майнеры из поздних слотов.
 */
export function previewPlacementPower(
  userMiners: UserMiner[],
  minersCatalog: Miner[],
  availablePower: number,
  userMinerId: string,
  targetSlot: number
): IPlacementPreview {
  const placed = userMiners.filter((m) => m.slot_index !== null);
  const before = distributePower(placed, minersCatalog, availablePower).poweredIds;

  const after = userMiners
    .map((m) => (m.id === userMinerId ? { ...m, slot_index: targetSlot } : m))
    .filter((m) => m.slot_index !== null);
  const powered = distributePower(after, minersCatalog, availablePower).poweredIds;

  return {
    willBePowered: powered.has(userMinerId),
    unpoweredIds: Array.from(before).filter((id) => id !== userMinerId && !powered.has(id)),
  };
}

/** Состояние майнера на сцене */
export type TMinerStatus = "working" | "no_power";

export function getMinerStatus(userMinerId: string, poweredIds: Set<string>): TMinerStatus {
  return poweredIds.has(userMinerId) ? "working" : "no_power";
}

/** Код нарушения UNIQUE (user_id, slot_index) в PostgreSQL */
export const PG_UNIQUE_VIOLATION = "23505";
