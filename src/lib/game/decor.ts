import type { DecorItem, DecorKind, UserDecor } from "@/types/game";
import { MAX_DECOR_PERCENT } from "./economy";

export const DECOR_KIND_LABELS: Record<DecorKind, string> = {
  poster: "Постеры",
  rug: "Ковры",
  neon: "Неон",
  wall: "Стены",
  floor: "Пол",
  desk: "Стол",
};

export const DECOR_KINDS: DecorKind[] = ["poster", "neon", "rug", "wall", "floor", "desk"];

type TDecorSeed = [key: string, name: string, kind: DecorKind, price: number, bonus: number, description: string, sort: number];

const DECOR_SEED: TDecorSeed[] = [
  ["poster_hodl", "Постер «HODL»", "poster", 5, 0.5, "Классика для стены майнера", 10],
  ["poster_moon", "Постер «To the Moon»", "poster", 60, 1.0, "Ракета летит к луне", 11],
  ["poster_matrix", "Постер «Matrix»", "poster", 900, 2.0, "Зелёный код бежит по стене", 12],
  ["rug_basic", "Серый коврик", "rug", 8, 0.5, "Чтобы стул не царапал пол", 20],
  ["rug_coin", "Ковёр «OVK-монета»", "rug", 120, 1.0, "Круглый ковёр с золотой монетой", 21],
  ["rug_circuit", "Ковёр «Плата»", "rug", 1500, 2.0, "Узор печатной платы", 22],
  ["neon_ovk", "Неон «OVK»", "neon", 40, 1.0, "Зелёная неоновая вывеска", 30],
  ["neon_bolt", "Неон «Молния»", "neon", 400, 1.5, "Жёлтая молния над стойкой", 31],
  ["neon_rainbow", "Неон «Rainbow»", "neon", 6000, 2.0, "Переливается всеми цветами", 32],
  ["wall_brick", "Кирпичные стены", "wall", 30, 0.5, "Лофт-стиль для гаражного майнинга", 40],
  ["wall_server", "Стены серверной", "wall", 700, 1.5, "Тёмные панели дата-центра", 41],
  ["wall_synth", "Стены «Synthwave»", "wall", 9000, 2.0, "Закат 80-х в пикселях", 42],
  ["floor_tiles", "Плитка", "floor", 25, 0.5, "Чёрно-белая шахматка", 50],
  ["floor_metal", "Металлический пол", "floor", 650, 1.5, "Рифлёный пол технозоны", 51],
  ["floor_grid", "Неоновая сетка", "floor", 8000, 2.0, "Светящаяся сетка киберпространства", 52],
  ["desk_mug", "Кружка «OVK»", "desk", 15, 0.5, "Горячий кофе для ночного майнинга", 60],
  ["desk_cactus", "Кактус-биткоин", "desk", 300, 1.0, "Колючий талисман на удачу", 61],
  ["desk_lamp", "Неоновая лампа", "desk", 2500, 1.5, "Светится в такт хешрейту", 62],
  ["desk_trophy", "Золотой кубок", "desk", 20000, 2.0, "Награда лучшему майнеру", 63],
];

export const DEFAULT_DECOR_CATALOG: DecorItem[] = DECOR_SEED.map(
  ([key, name, kind, price_ovk, bonus_percent, description, sort_order]) => ({
    key,
    name,
    kind,
    price_ovk,
    bonus_percent,
    description,
    sort_order,
  })
);

export function getDecorRoom(ud: UserDecor): number {
  const r = Math.floor(Number(ud.room_index ?? 1));
  return r >= 1 && r <= 3 ? r : 1;
}

export function getEquippedDecor(
  userDecor: UserDecor[],
  catalog: DecorItem[],
  room?: number
): Partial<Record<DecorKind, DecorItem>> {
  const result: Partial<Record<DecorKind, DecorItem>> = {};
  for (const ud of userDecor) {
    if (!ud.equipped) continue;
    if (room !== undefined && getDecorRoom(ud) !== room) continue;
    const item = catalog.find((d) => d.key === ud.decor_key);
    if (item) result[item.kind] = item;
  }
  return result;
}

export function getDecorBonusPercent(userDecor: UserDecor[], catalog: DecorItem[]): number {
  const total = [1, 2, 3].reduce((sum, room) => {
    const equipped = getEquippedDecor(userDecor, catalog, room);
    return sum + Object.values(equipped).reduce((s, item) => s + Number(item?.bonus_percent ?? 0), 0);
  }, 0);
  return Math.min(total, MAX_DECOR_PERCENT);
}
