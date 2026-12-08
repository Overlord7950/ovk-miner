import type { UserMiner, Miner, UserGenerator, Generator, OfficeStats } from "@/types/game";
import { getUserGeneratorOutput, getUserMinerIncome } from "./upgrades";

export function calculateTotalIncome(
  userMiners: UserMiner[],
  minersCatalog: Miner[]
): number {
  return userMiners
    .filter((um) => um.slot_index !== null)
    .reduce((total, um) => {
      const miner = minersCatalog.find((m) => m.id === um.miner_id);
      return total + getUserMinerIncome(um, miner);
    }, 0);
}

export function calculateTotalPower(
  userMiners: UserMiner[],
  minersCatalog: Miner[]
): number {
  return userMiners
    .filter((um) => um.slot_index !== null)
    .reduce((total, um) => {
      const miner = minersCatalog.find((m) => m.id === um.miner_id);
      return total + (miner?.power_watts || 0);
    }, 0);
}

export function calculateAvailablePower(
  userGenerators: UserGenerator[],
  generatorsCatalog: Generator[],
  unlockedSlots: number
): number {
  return userGenerators
    .filter((ug) => ug.slot_index >= 1 && ug.slot_index <= unlockedSlots)
    .reduce((total, ug) => {
      const generator = generatorsCatalog.find((g) => g.id === ug.generator_id);
      return total + getUserGeneratorOutput(ug, generator);
    }, 0);
}

export const MAX_BOOST_PERCENT = 50;
export const MAX_DECOR_PERCENT = 10;
export const DEFICIT_INCOME_FACTOR = 0.5;

export function distributePower(
  placedMiners: UserMiner[],
  minersCatalog: Miner[],
  availablePower: number
): { poweredIds: Set<string>; poweredWatts: number; poweredIncome: number; unpoweredIncome: number } {
  const poweredIds = new Set<string>();
  let poweredWatts = 0;
  let poweredIncome = 0;
  let unpoweredIncome = 0;

  const ordered = [...placedMiners].sort(
    (a, b) => (a.slot_index ?? 0) - (b.slot_index ?? 0)
  );

  for (const um of ordered) {
    const miner = minersCatalog.find((m) => m.id === um.miner_id);
    if (!miner) continue;
    if (poweredWatts + miner.power_watts <= availablePower) {
      poweredWatts += miner.power_watts;
      poweredIncome += getUserMinerIncome(um, miner);
      poweredIds.add(um.id);
    } else {
      unpoweredIncome += getUserMinerIncome(um, miner);
    }
  }

  return { poweredIds, poweredWatts, poweredIncome, unpoweredIncome };
}

export interface IncomeBonuses {
  boostPercent?: number;
  decorPercent?: number;
  systemMultiplier?: number;
}

export function getOfficeStats(
  userMiners: UserMiner[],
  minersCatalog: Miner[],
  totalSlots: number,
  userGenerators: UserGenerator[],
  generatorsCatalog: Generator[],
  unlockedGenSlots: number,
  bonuses: IncomeBonuses = {}
): OfficeStats {
  const placedMiners = userMiners.filter((um) => um.slot_index !== null);
  const inventoryMiners = userMiners.filter((um) => um.slot_index === null);

  const enrichedPlaced = placedMiners.map((um) => ({
    ...um,
    miner: minersCatalog.find((m) => m.id === um.miner_id),
  }));

  const enrichedInventory = inventoryMiners.map((um) => ({
    ...um,
    miner: minersCatalog.find((m) => m.id === um.miner_id),
  }));

  const totalOvkPerMinute = calculateTotalIncome(userMiners, minersCatalog);
  const totalPowerWatts = calculateTotalPower(userMiners, minersCatalog);
  const availablePowerWatts = calculateAvailablePower(userGenerators, generatorsCatalog, unlockedGenSlots);
  const { poweredIds, poweredWatts, poweredIncome, unpoweredIncome } = distributePower(
    placedMiners,
    minersCatalog,
    availablePowerWatts
  );

  const boostPercent = Math.min(Math.max(bonuses.boostPercent ?? 0, 0), MAX_BOOST_PERCENT);
  const decorPercent = Math.min(Math.max(bonuses.decorPercent ?? 0, 0), MAX_DECOR_PERCENT);
  const rawSystem = Number(bonuses.systemMultiplier ?? 1);
  const systemMultiplier = Number.isFinite(rawSystem) && rawSystem > 0 ? Math.min(rawSystem, 10) : 1;
  const incomeMultiplier = (1 + decorPercent / 100) * (1 + boostPercent / 100) * systemMultiplier;

  const baseIncome = poweredIncome + unpoweredIncome * DEFICIT_INCOME_FACTOR;
  const powerEfficiency = totalOvkPerMinute > 0 ? baseIncome / totalOvkPerMinute : 1;
  const effectiveOvkPerMinute = baseIncome * incomeMultiplier;
  const isPowerDeficit = poweredIds.size < placedMiners.length;

  return {
    totalOvkPerMinute,
    effectiveOvkPerMinute,
    totalPowerWatts,
    poweredPowerWatts: poweredWatts,
    availablePowerWatts,
    usedSlots: placedMiners.length,
    availableSlots: totalSlots - placedMiners.length,
    placedMiners: enrichedPlaced,
    inventoryMiners: enrichedInventory,
    poweredMinerIds: poweredIds,
    powerEfficiency,
    isPowerDeficit,
    boostPercent,
    decorPercent,
    systemMultiplier,
    incomeMultiplier,
  };
}

export function canAfford(balance: number, price: number): boolean {
  return balance >= price;
}

export function hasAvailableSlot(
  userMiners: UserMiner[],
  totalSlots: number
): boolean {
  const usedSlots = userMiners.filter((um) => um.slot_index !== null).length;
  return usedSlots < totalSlots;
}

export function findAvailableSlot(
  userMiners: UserMiner[],
  totalSlots: number
): number | null {
  const usedSlots = new Set(
    userMiners
      .filter((um) => um.slot_index !== null)
      .map((um) => um.slot_index as number)
  );

  for (let i = 0; i < totalSlots; i++) {
    if (!usedSlots.has(i)) {
      return i;
    }
  }
  return null;
}

export function findAvailableGeneratorSlot(
  userGenerators: UserGenerator[],
  unlockedSlots: number
): number | null {
  const usedSlots = new Set(userGenerators.map((ug) => ug.slot_index));

  for (let i = 1; i <= unlockedSlots; i++) {
    if (!usedSlots.has(i)) {
      return i;
    }
  }
  return null;
}

export function canPlaceMiner(
  miner: Miner,
  currentPower: number,
  maxPower: number
): boolean {
  return currentPower + miner.power_watts <= maxPower;
}

export function getOvkPerSecond(ovkPerMinute: number): number {
  return ovkPerMinute / 60;
}

export function getSlotUpgradeCost(currentSlots: number): number {
  const BASE_SLOT_PRICE = 10;
  const GROWTH_RATE = 1.5;
  const slotsAboveBase = Math.max(0, currentSlots - 6);
  return BASE_SLOT_PRICE * Math.pow(GROWTH_RATE, slotsAboveBase);
}

export function getGeneratorSlotUpgradeCost(currentGenSlots: number): number {
  const BASE_PRICE = 100;
  const GROWTH_RATE = 2.5;
  const slotsAboveBase = Math.max(0, currentGenSlots - 1);
  return BASE_PRICE * Math.pow(GROWTH_RATE, slotsAboveBase);
}

export function getOvkPerHour(ovkPerMinute: number): number {
  return ovkPerMinute * 60;
}

export const RACK_PRICES: readonly number[] = [0, 200, 2500, 30000];

export function getRackCost(ownedRacks: number): number | null {
  const owned = Math.max(1, Math.floor(ownedRacks));
  return owned < RACK_PRICES.length ? RACK_PRICES[owned] : null;
}

export const MINER_SELL_RATIO = 0.5;

export function getMinerSellPrice(priceOvk: number): number {
  const price = Number(priceOvk);
  if (!Number.isFinite(price) || price <= 0) return 0;
  return Math.round(price * MINER_SELL_RATIO * 1e6) / 1e6;
}
