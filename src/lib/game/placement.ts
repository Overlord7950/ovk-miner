import type { Miner, UserMiner } from "@/types/game";
import { distributePower } from "./economy";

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
  return getAllRackRanges(owner).reduce((sum, range) => sum + range.cap, 0);
}

export function getRackIndex(slotIndex: number, owner?: IRackOwner | null): number {
  const ranges = getRackSlotRanges(owner ?? null);
  const found = ranges.find((r) => slotIndex >= r.start && slotIndex < r.start + r.cap);
  return found ? found.index : Math.floor(slotIndex / SLOTS_PER_RACK);
}

export type TSlotZone = "shelf" | "rack";

export function getSlotZone(slotIndex: number): TSlotZone {
  return slotIndex < SHELF_SLOTS ? "shelf" : "rack";
}

export function getUsableSlotCount(officeSlots: number): number {
  if (!Number.isFinite(officeSlots)) return 0;
  return Math.max(0, Math.min(Math.floor(officeSlots), MAX_OFFICE_SLOTS));
}

export type TSlotBounds = number | readonly number[];

export function isSlotInBounds(slotIndex: number, officeSlots: TSlotBounds): boolean {
  if (typeof officeSlots !== "number") return Number.isInteger(slotIndex) && officeSlots.includes(slotIndex);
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

export function validatePlacement(
  userMiners: UserMiner[],
  userMinerId: string,
  targetSlot: number,
  officeSlots: TSlotBounds,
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

export function getFreeSlots(userMiners: UserMiner[], officeSlots: TSlotBounds): number[] {
  const used = new Set(
    userMiners.filter((m) => m.slot_index !== null).map((m) => m.slot_index as number)
  );
  if (typeof officeSlots !== "number") return officeSlots.filter((s) => !used.has(s));
  const free: number[] = [];
  for (let i = 0; i < getUsableSlotCount(officeSlots); i++) {
    if (!used.has(i)) free.push(i);
  }
  return free;
}

export interface IPlacementPreview {
  willBePowered: boolean;
  unpoweredIds: string[];
}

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

export type TMinerStatus = "working" | "no_power";

export function getMinerStatus(userMinerId: string, poweredIds: Set<string>): TMinerStatus {
  return poweredIds.has(userMinerId) ? "working" : "no_power";
}

export const PG_UNIQUE_VIOLATION = "23505";

export const ROOM_COUNT = 3;
export const ROOM_SLOT_STRIDE = MAX_OFFICE_SLOTS;
export const ROOM_RACK_PRICES: Record<number, readonly number[]> = {
  2: [5_000, 20_000, 80_000, 250_000],
  3: [50_000, 200_000, 800_000, 2_500_000],
};

export interface IRoomRackOwner extends IRackOwner {
  rack_count_2?: number | null;
  rack_layout_2?: unknown;
  rack_count_3?: number | null;
  rack_layout_3?: unknown;
}

export function clampRoom(room: number | null | undefined): number {
  const r = Math.floor(Number(room));
  return r >= 1 && r <= ROOM_COUNT ? r : 1;
}

export function getRoomOfSlot(slotIndex: number): number {
  return clampRoom(Math.floor(slotIndex / ROOM_SLOT_STRIDE) + 1);
}

export function getRoomSlotOffset(room: number): number {
  return (clampRoom(room) - 1) * ROOM_SLOT_STRIDE;
}

export function getRoomRackLayout(owner: IRoomRackOwner | null | undefined, room: number): IRackLayoutEntry[] {
  const r = clampRoom(room);
  if (r === 1) return getRackLayout(owner);
  const rawCount = Number(r === 2 ? owner?.rack_count_2 : owner?.rack_count_3);
  const count = Number.isFinite(rawCount) ? Math.max(0, Math.min(MAX_RACKS, Math.floor(rawCount))) : 0;
  const rawLayout = r === 2 ? owner?.rack_layout_2 : owner?.rack_layout_3;
  const raw = Array.isArray(rawLayout) ? (rawLayout as unknown[]) : [];
  return Array.from({ length: count }, (_, i) => parseLayoutEntry(raw[i]) ?? { id: null, cap: SLOTS_PER_RACK });
}

export function getRoomRackRanges(owner: IRoomRackOwner | null | undefined, room: number): IRackSlotRange[] {
  const r = clampRoom(room);
  let start = getRoomSlotOffset(r);
  const limit = start + ROOM_SLOT_STRIDE;
  const base = (r - 1) * MAX_RACKS;
  return getRoomRackLayout(owner, r)
    .map((entry, i) => {
      const range = { ...entry, index: base + i, start };
      start += entry.cap;
      return range;
    })
    .filter((range) => range.start < limit)
    .map((range) => ({ ...range, cap: Math.min(range.cap, limit - range.start) }));
}

export function getAllRackRanges(owner: IRoomRackOwner | null | undefined): IRackSlotRange[] {
  return [1, 2, 3].flatMap((room) => getRoomRackRanges(owner, room));
}

export function getRoomActiveSlots(owner: IRoomRackOwner | null | undefined, room: number): number[] {
  return getRoomRackRanges(owner, room).flatMap((range) => Array.from({ length: range.cap }, (_, i) => range.start + i));
}

export function getAllActiveSlots(owner: IRoomRackOwner | null | undefined): number[] {
  return [1, 2, 3].flatMap((room) => getRoomActiveSlots(owner, room));
}

export function getRoomRackCost(room: number, ownedInRoom: number): number | null {
  const prices = ROOM_RACK_PRICES[clampRoom(room)];
  if (!prices) return null;
  const owned = Math.max(0, Math.floor(ownedInRoom));
  return owned < prices.length ? prices[owned] : null;
}

export function getRackNumberInRoom(slotIndex: number, owner?: IRoomRackOwner | null): number {
  const room = getRoomOfSlot(slotIndex);
  const found = getRoomRackRanges(owner ?? null, room).find((r) => slotIndex >= r.start && slotIndex < r.start + r.cap);
  return found ? found.index - (room - 1) * MAX_RACKS : 0;
}
