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
export const MIN_RACK_CAPACITY = 2;
export const MAX_RACK_CAPACITY = 12;
export const MAX_OFFICE_SLOTS = MAX_RACKS * MAX_RACK_CAPACITY;

export interface IRackOwner {
  rack_count?: number | null;
  office_slots?: number | null;
  rack_layout?: unknown;
}

export interface IRackLayoutEntry {
  id: number | null;
  cap: number;
}

export interface IRackSlotRange extends IRackLayoutEntry {
  index: number;
  start: number;
}

export function clampRackCapacity(value: number): number {
  if (!Number.isFinite(value)) return SLOTS_PER_RACK;
  return Math.min(MAX_RACK_CAPACITY, Math.max(MIN_RACK_CAPACITY, Math.floor(value)));
}

function parseLayoutEntry(raw: unknown): IRackLayoutEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const entry = raw as { id?: unknown; cap?: unknown };
  const cap = Number(entry.cap);
  if (!Number.isFinite(cap) || cap <= 0) return null;
  const id = entry.id === null || entry.id === undefined ? null : Number(entry.id);
  return { id: id !== null && Number.isInteger(id) ? id : null, cap: clampRackCapacity(cap) };
}

export function getRackLayout(owner: IRackOwner | null | undefined): IRackLayoutEntry[] {
  const count = getRackCount(owner);
  const raw = Array.isArray(owner?.rack_layout) ? (owner?.rack_layout as unknown[]) : [];
  return Array.from({ length: count }, (_, i) => {
    if (i === 0) return { id: null, cap: SLOTS_PER_RACK };
    return parseLayoutEntry(raw[i]) ?? { id: null, cap: SLOTS_PER_RACK };
  });
}

export function getRackSlotRanges(owner: IRackOwner | null | undefined): IRackSlotRange[] {
  let start = 0;
  return getRackLayout(owner).map((entry, index) => {
    const range = { ...entry, index, start };
    start += entry.cap;
    return range;
  });
}

export function getRackColumns(capacity: number): number {
  return capacity > SHELF_SLOTS ? 3 : SLOTS_PER_TIER;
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
  return Math.min(
    getRackLayout(owner).reduce((sum, entry) => sum + entry.cap, 0),
    MAX_OFFICE_SLOTS
  );
}

export function getRackIndex(slotIndex: number, owner?: IRackOwner | null): number {
  const ranges = getRackSlotRanges(owner ?? null);
  const found = ranges.find((r) => slotIndex >= r.start && slotIndex < r.start + r.cap);
  return found ? found.index : Math.floor(slotIndex / SLOTS_PER_RACK);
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
  out_of_bounds: "Слот недоступен — добавьте стеллаж в комнате",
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
