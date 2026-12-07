import type { Miner, UserMiner } from "@/types/game";

export const MERGE_COUNT = 3;
export const MERGE_STEP = 10;
export const MAX_MINER_ID = 100;

export interface MergeOption {
  miner: Miner;
  target: Miner;
  count: number;
}

export function getMergeOptions(inventory: UserMiner[], catalog: Miner[]): MergeOption[] {
  const counts = new Map<number, number>();
  for (const um of inventory) {
    if (um.slot_index !== null) continue;
    counts.set(um.miner_id, (counts.get(um.miner_id) ?? 0) + 1);
  }

  const options: MergeOption[] = [];
  counts.forEach((count, minerId) => {
    if (count < MERGE_COUNT) return;
    const miner = catalog.find((m) => m.id === minerId);
    const target = catalog.find((m) => m.id === minerId + MERGE_STEP);
    if (miner && target) options.push({ miner, target, count });
  });

  return options.sort((a, b) => a.miner.id - b.miner.id);
}
