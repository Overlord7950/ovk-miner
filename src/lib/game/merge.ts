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

export const MERGE_DONORS = MERGE_COUNT - 1;

export interface IMergePlan {
  main: UserMiner;
  target: Miner | null;
  candidates: UserMiner[];
  donors: UserMiner[];
  have: number;
  missing: number;
  inventoryCount: number;
  placedCount: number;
  ready: boolean;
}

function levelOf(um: UserMiner): number {
  return Math.max(0, Math.min(3, Math.floor(Number(um.upgrade_level ?? 0)) || 0));
}

function timeOf(um: UserMiner): number {
  const t = new Date(um.purchased_at).getTime();
  return Number.isFinite(t) ? t : 0;
}

export function compareDonors(a: UserMiner, b: UserMiner): number {
  return (
    levelOf(a) - levelOf(b) ||
    Number(a.slot_index !== null) - Number(b.slot_index !== null) ||
    timeOf(a) - timeOf(b) ||
    a.id.localeCompare(b.id)
  );
}

export function getMergeTarget(minerId: number, catalog: Miner[]): Miner | null {
  const targetId = minerId + MERGE_STEP;
  if (minerId < 1 || targetId > MAX_MINER_ID) return null;
  return catalog.find((m) => m.id === targetId) ?? null;
}

export function getMergePlan(
  main: UserMiner,
  owned: UserMiner[],
  catalog: Miner[],
  blockedIds: ReadonlySet<string> = new Set()
): IMergePlan {
  const target = getMergeTarget(main.miner_id, catalog);
  const candidates = owned
    .filter(
      (um) =>
        um.id !== main.id &&
        um.user_id === main.user_id &&
        um.miner_id === main.miner_id &&
        !blockedIds.has(um.id) &&
        catalog.some((m) => m.id === um.miner_id)
    )
    .sort(compareDonors);
  const donors = candidates.slice(0, MERGE_DONORS);
  const have = Math.min(MERGE_COUNT, 1 + candidates.length);
  return {
    main,
    target,
    candidates,
    donors,
    have,
    missing: Math.max(0, MERGE_COUNT - 1 - candidates.length),
    inventoryCount: candidates.filter((um) => um.slot_index === null).length,
    placedCount: candidates.filter((um) => um.slot_index !== null).length,
    ready: Boolean(target) && donors.length === MERGE_DONORS,
  };
}

export interface IMergePartsCost {
  total: number;
  fans: number;
  boards: number;
  wires: number;
}

export function getMergePartsCost(targetMinerId: number): IMergePartsCost {
  const tier = Math.max(1, Math.ceil(targetMinerId / 10));
  const total = 10 * tier;
  const fans = Math.round(total * 0.4);
  const boards = Math.round(total * 0.3);
  return { total, fans, boards, wires: total - fans - boards };
}
