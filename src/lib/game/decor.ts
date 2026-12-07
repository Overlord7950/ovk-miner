import type { DecorItem, DecorKind, UserDecor } from "@/types/game";
import { MAX_DECOR_PERCENT } from "./economy";

export const DECOR_KIND_LABELS: Record<DecorKind, string> = {
  poster: "Постеры",
  rug: "Ковры",
  neon: "Неон",
  wall: "Стены",
  floor: "Пол",
};

export const DECOR_KINDS: DecorKind[] = ["poster", "neon", "rug", "wall", "floor"];

/** Надетые предметы по типам (по одному на тип) */
export function getEquippedDecor(
  userDecor: UserDecor[],
  catalog: DecorItem[]
): Partial<Record<DecorKind, DecorItem>> {
  const result: Partial<Record<DecorKind, DecorItem>> = {};
  for (const ud of userDecor) {
    if (!ud.equipped) continue;
    const item = catalog.find((d) => d.key === ud.decor_key);
    if (item) result[item.kind] = item;
  }
  return result;
}

export function getDecorBonusPercent(userDecor: UserDecor[], catalog: DecorItem[]): number {
  const equipped = getEquippedDecor(userDecor, catalog);
  const total = Object.values(equipped).reduce(
    (sum, item) => sum + Number(item?.bonus_percent ?? 0),
    0
  );
  return Math.min(total, MAX_DECOR_PERCENT);
}
