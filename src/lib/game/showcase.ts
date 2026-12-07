import type { Miner } from "@/types/game";

export const SHOWCASE_PER_RARITY = 3;

export const RARITY_RANGES: ReadonlyArray<readonly [number, number]> = [
  [1, 9],
  [10, 18],
  [19, 27],
  [28, 36],
  [37, 45],
  [46, 54],
  [55, 63],
  [64, 72],
  [73, 81],
  [82, 90],
  [91, 99],
  [100, 100],
];

function pickShowcase(from: number, to: number): number[] {
  if (from === to) return [from];
  return Array.from(new Set([from, Math.round((from + to) / 2), to]));
}

export const SHOWCASE_MINER_IDS: ReadonlySet<number> = new Set(
  RARITY_RANGES.flatMap(([from, to]) => pickShowcase(from, to))
);

export const CUSTOM_MINER_MIN_ID = 101;

export function isShowcaseMiner(miner: Pick<Miner, "id">): boolean {
  return miner.id >= CUSTOM_MINER_MIN_ID || SHOWCASE_MINER_IDS.has(miner.id);
}

export function getShowcaseMiners(catalog: Miner[]): Miner[] {
  return catalog.filter(isShowcaseMiner);
}
