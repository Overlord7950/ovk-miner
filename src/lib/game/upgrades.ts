import type { Generator, Miner, UserGenerator, UserMiner } from "@/types/game";

export const MAX_UPGRADE_LEVEL = 3;
export const MINER_UPGRADE_INCOME: readonly number[] = [1, 1.15, 1.35, 1.6];
export const GENERATOR_UPGRADE_OUTPUT: readonly number[] = [1, 1.1, 1.25, 1.45];
export const UPGRADE_COST_FACTOR: readonly number[] = [0.5, 1, 2];
export const RGB_LEVEL = MAX_UPGRADE_LEVEL;

export function clampUpgradeLevel(level: unknown): number {
  const n = Number(level);
  if (!Number.isFinite(n)) return 0;
  return Math.min(MAX_UPGRADE_LEVEL, Math.max(0, Math.floor(n)));
}

export function getMinerIncome(miner: Pick<Miner, "ovk_per_minute"> | undefined, level: unknown = 0): number {
  if (!miner) return 0;
  return Number(miner.ovk_per_minute) * MINER_UPGRADE_INCOME[clampUpgradeLevel(level)];
}

export function getUserMinerIncome(um: Pick<UserMiner, "upgrade_level">, miner: Pick<Miner, "ovk_per_minute"> | undefined): number {
  return getMinerIncome(miner, um.upgrade_level);
}

export function getGeneratorOutput(generator: Pick<Generator, "power_output_watts"> | undefined, level: unknown = 0): number {
  if (!generator) return 0;
  return Math.round(Number(generator.power_output_watts) * GENERATOR_UPGRADE_OUTPUT[clampUpgradeLevel(level)]);
}

export function getUserGeneratorOutput(ug: Pick<UserGenerator, "upgrade_level">, generator: Pick<Generator, "power_output_watts"> | undefined): number {
  return getGeneratorOutput(generator, ug.upgrade_level);
}

export function getUpgradeCost(basePrice: number, currentLevel: unknown): number | null {
  const level = clampUpgradeLevel(currentLevel);
  if (level >= MAX_UPGRADE_LEVEL) return null;
  const price = Number(basePrice);
  if (!Number.isFinite(price) || price < 0) return null;
  return Math.round(price * UPGRADE_COST_FACTOR[level] * 1e6) / 1e6;
}

export function getUpgradeBonusPercent(table: readonly number[], level: unknown): number {
  return Math.round((table[clampUpgradeLevel(level)] - 1) * 100);
}

export function isRgbLevel(level: unknown): boolean {
  return clampUpgradeLevel(level) >= RGB_LEVEL;
}
