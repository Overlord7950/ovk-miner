import type { UserMiner, Miner, OfficeStats } from "@/types/game";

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

export function getOfficeStats(
  userMiners: UserMiner[],
  minersCatalog: Miner[],
  totalSlots: number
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

  return {
    totalOvkPerMinute: calculateTotalIncome(userMiners, minersCatalog),
    totalPowerWatts: calculateTotalPower(userMiners, minersCatalog),
    usedSlots: placedMiners.length,
    availableSlots: totalSlots - placedMiners.length,
    placedMiners: enrichedPlaced,
    inventoryMiners: enrichedInventory,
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

export function getPowerUpgradeCost(currentMaxPower: number): number {
  const BASE_POWER_PRICE = 50;
  const GROWTH_RATE = 1.4;
  const upgradeLevel = Math.floor((currentMaxPower - 500) / 500);
  return BASE_POWER_PRICE * Math.pow(GROWTH_RATE, upgradeLevel);
}

export function getPowerUpgradeAmount(): number {
  return 500;
}

export function getOvkPerHour(ovkPerMinute: number): number {
  return ovkPerMinute * 60;
}
