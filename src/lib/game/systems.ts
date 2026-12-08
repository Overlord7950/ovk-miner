import type { Miner, UserMiner } from "@/types/game";

export type TPoolMode = "ovk" | "exp" | "parts";

export const POOL_MODES: readonly TPoolMode[] = ["ovk", "exp", "parts"] as const;
export const POOL_MODE_COOLDOWN_MS = 10 * 60_000;
export const SERVICE_COOLDOWN_MS = 5 * 60_000;
export const SERVICE_PARTS_COST = 5;
export const MAX_COOLING_LEVEL = 5;
export const MAX_PRESTIGE = 10;
export const OVERHEAT_TEMP = 80;
export const CRITICAL_TEMP = 95;

export const POOL_MODE_INFO: Record<TPoolMode, { label: string; short: string; rate: number; exp: number; parts: boolean; hint: string }> = {
  ovk: { label: "Фокус на OVK", short: "OVK", rate: 1, exp: 1, parts: false, hint: "100% добычи OVK, обычный EXP" },
  exp: { label: "Фокус на EXP", short: "EXP", rate: 0.75, exp: 2, parts: false, hint: "75% добычи OVK, ×2 EXP за освобождение" },
  parts: { label: "Фарм деталей", short: "DET", rate: 0.8, exp: 1, parts: true, hint: "80% добычи OVK, детали за каждое освобождение" },
};

export function isPoolMode(value: unknown): value is TPoolMode {
  return typeof value === "string" && (POOL_MODES as readonly string[]).includes(value);
}

export interface IOfficeSystems {
  temp: number;
  heatMult: number;
  rackBonus: number;
  poolMode: TPoolMode;
  poolModeAt: string | null;
  parts: number;
  prestigeLevel: number;
  prestigeMult: number;
  coolingLevel: number;
  servicedAt: string | null;
  systemMult: number;
  serviceCost: number;
  coolerCost: number | null;
  prestigeRequired: number;
  ready: boolean;
}

export const DEFAULT_SYSTEMS: IOfficeSystems = {
  temp: 30,
  heatMult: 1,
  rackBonus: 0,
  poolMode: "ovk",
  poolModeAt: null,
  parts: 0,
  prestigeLevel: 0,
  prestigeMult: 1,
  coolingLevel: 0,
  servicedAt: null,
  systemMult: 1,
  serviceCost: 0.5,
  coolerCost: 25,
  prestigeRequired: 100,
  ready: false,
};

export type THeatState = "cool" | "warm" | "hot" | "critical";

export function getHeatState(temp: number): THeatState {
  if (!Number.isFinite(temp)) return "cool";
  if (temp >= CRITICAL_TEMP) return "critical";
  if (temp >= OVERHEAT_TEMP) return "hot";
  if (temp >= 65) return "warm";
  return "cool";
}

export function getHeatMultiplier(temp: number): number {
  if (temp >= CRITICAL_TEMP) return 0.7;
  if (temp >= OVERHEAT_TEMP) return 0.85;
  return 1;
}

export function getCoolerCost(level: number): number | null {
  const l = Math.max(0, Math.floor(level || 0));
  return l >= MAX_COOLING_LEVEL ? null : 25 * Math.pow(6, l);
}

export function getPrestigeRequiredLevel(prestige: number): number {
  return 100 + 10 * Math.max(0, Math.floor(prestige || 0));
}

export function getPrestigeMultiplier(prestige: number): number {
  return 1 + 0.1 * Math.min(MAX_PRESTIGE, Math.max(0, Math.floor(prestige || 0)));
}

export function getDisassembleParts(tier: number, upgradeLevel: number | null | undefined): number {
  const t = Math.max(1, Math.floor(tier || 1));
  const l = Math.min(3, Math.max(0, Math.floor(Number(upgradeLevel ?? 0) || 0)));
  return 2 * t + 3 * l;
}

export function getPartsUpgradeCost(tier: number, upgradeLevel: number | null | undefined): number | null {
  const l = Math.min(3, Math.max(0, Math.floor(Number(upgradeLevel ?? 0) || 0)));
  if (l >= 3) return null;
  return 10 * Math.max(1, Math.floor(tier || 1)) * (l + 1);
}

export function getReleaseParts(tier: number, upgradeLevel: number | null | undefined, fill: number): number {
  const t = Math.max(1, Math.floor(tier || 1));
  const l = Math.min(3, Math.max(0, Math.floor(Number(upgradeLevel ?? 0) || 0)));
  const f = Math.min(1, Math.max(0, Number.isFinite(fill) ? fill : 0));
  return Math.max(0, Math.floor(t * (1 + 0.5 * l) * f));
}

export function getMinerTemperature(officeTemp: number, tier: number, powered: boolean, rackFill: number): number {
  const base = Number.isFinite(officeTemp) ? officeTemp : 30;
  const t = Math.max(1, Math.min(10, Math.floor(tier || 1)));
  const fill = Math.min(1, Math.max(0, rackFill));
  const value = base - 4 + (t - 1) * 0.9 + fill * 6 - (powered ? 0 : 12);
  return Math.round(Math.max(18, value) * 10) / 10;
}

export function cooldownLeft(stamp: string | null, cooldownMs: number, now: number): number {
  if (!stamp) return 0;
  const t = Date.parse(stamp);
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, t + cooldownMs - now);
}

export function planAutoFill(
  userMiners: UserMiner[],
  catalog: Miner[],
  freeSlots: number[]
): Array<{ userMinerId: string; slot: number }> {
  const income = (um: UserMiner) => {
    const m = um.miner ?? catalog.find((c) => c.id === um.miner_id);
    return m ? m.ovk_per_minute * (1 + 0.2 * Number(um.upgrade_level ?? 0)) : 0;
  };
  const pool = userMiners
    .filter((um) => um.slot_index === null)
    .sort((a, b) => income(b) - income(a));
  const slots = [...freeSlots].sort((a, b) => a - b);
  return pool.slice(0, slots.length).map((um, i) => ({ userMinerId: um.id, slot: slots[i] }));
}

export type TInventorySort = "income" | "tier" | "id" | "level" | "power";
export type TInventoryFilter = "all" | "mergeable" | "upgradable" | "rgb";

export function countCopies(userMiners: UserMiner[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const um of userMiners) map.set(um.miner_id, (map.get(um.miner_id) ?? 0) + 1);
  return map;
}
