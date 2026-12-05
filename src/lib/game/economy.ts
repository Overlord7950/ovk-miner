import type { UserMiner, Miner, UserGenerator, Generator, OfficeStats } from "@/types/game";

export function calculateTotalIncome(
  userMiners: UserMiner[],
  minersCatalog: Miner[]
): number {
  return userMiners
    .filter((um) => um.slot_index !== null)
    .reduce((total, um) => {
      const miner = minersCatalog.find((m) => m.id === um.miner_id);
      return total + (miner?.ovk_per_minute || 0);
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
      return total + (generator?.power_output_watts || 0);
    }, 0);
}

export function calculatePowerEfficiency(
  usedPower: number,
  availablePower: number
): number {
  if (availablePower <= 0) return 0;
  if (usedPower <= availablePower) return 1;
  return 0.5;
}

export function getOfficeStats(
  userMiners: UserMiner[],
  minersCatalog: Miner[],
  totalSlots: number,
  userGenerators: UserGenerator[],
  generatorsCatalog: Generator[],
  unlockedGenSlots: number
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
  const powerEfficiency = calculatePowerEfficiency(totalPowerWatts, availablePowerWatts);
  const effectiveOvkPerMinute = totalOvkPerMinute * powerEfficiency;
  const isPowerDeficit = totalPowerWatts > availablePowerWatts;

  return {
    totalOvkPerMinute,
    effectiveOvkPerMinute,
    totalPowerWatts,
    availablePowerWatts,
    usedSlots: placedMiners.length,
    availableSlots: totalSlots - placedMiners.length,
    placedMiners: enrichedPlaced,
    inventoryMiners: enrichedInventory,
    powerEfficiency,
    isPowerDeficit,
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
