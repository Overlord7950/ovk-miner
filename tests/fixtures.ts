import type {
  ActiveBoost,
  DecorItem,
  DecorKind,
  Generator,
  Miner,
  MinerTier,
  UserDecor,
  UserGenerator,
  UserMiner,
} from "@/types/game";

/** Майнер каталога по формулам из CLAUDE.md */
export function catalogMiner(id: number): Miner {
  const tier = Math.ceil(id / 10) as MinerTier;
  return {
    id,
    name: `Miner ${id}`,
    tier,
    price_ovk: Math.pow(1.15, id - 1),
    ovk_per_minute: 0.01 * Math.pow(1.12, id - 1),
    power_watts: 10 + (id - 1) * 5 + (tier - 1) * 20,
  };
}

export function catalog(count = 100): Miner[] {
  return Array.from({ length: count }, (_, i) => catalogMiner(i + 1));
}

export function miner(id: number, ovk: number, watts: number): Miner {
  return { id, name: `M${id}`, tier: 1, price_ovk: 1, ovk_per_minute: ovk, power_watts: watts };
}

let seq = 0;
export function owned(minerId: number, slot: number | null, id?: string): UserMiner {
  seq += 1;
  return {
    id: id ?? `um-${seq}`,
    user_id: "u1",
    miner_id: minerId,
    slot_index: slot,
    purchased_at: "2026-01-01T00:00:00Z",
  };
}

export function generator(id: number, watts: number): Generator {
  return {
    id,
    name: `G${id}`,
    tier: 1,
    price_ovk: 1,
    power_output_watts: watts,
    is_starter: false,
    icon_key: "g",
  };
}

export function ownedGen(generatorId: number, slot: number): UserGenerator {
  return {
    id: `ug-${generatorId}-${slot}`,
    user_id: "u1",
    generator_id: generatorId,
    slot_index: slot,
    purchased_at: "2026-01-01T00:00:00Z",
  };
}

export function decorItem(key: string, kind: DecorKind, bonus: number): DecorItem {
  return { key, name: key, kind, price_ovk: 1, bonus_percent: bonus, description: null, sort_order: 0 };
}

export function userDecor(key: string, equipped: boolean): UserDecor {
  return { user_id: "u1", decor_key: key, equipped, purchased_at: "2026-01-01T00:00:00Z" };
}

export function boost(percent: number, expiresAt: number): ActiveBoost {
  return {
    id: `b-${percent}-${expiresAt}`,
    game_key: "stacker",
    score: 0,
    boost_percent: percent,
    finished_at: new Date(expiresAt - 86_400_000).toISOString(),
    boost_expires_at: new Date(expiresAt).toISOString(),
  };
}
