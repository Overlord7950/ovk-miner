import type { DecorKind } from "@/types/game";
import { DECOR_KINDS } from "@/lib/game/decor";
import { MAX_RACK_CAPACITY, MIN_RACK_CAPACITY } from "@/lib/game/placement";
import { CUSTOM_MINER_MIN_ID } from "@/lib/game/showcase";

export const MINER_RARITIES = [
  "common",
  "uncommon",
  "rare",
  "super_rare",
  "epic",
  "legendary",
  "mythic",
  "cosmic",
  "divine",
  "immortal",
  "supreme",
  "galactic",
] as const;

export type TMinerRarity = (typeof MINER_RARITIES)[number];

export const MAX_SPRITE_BYTES = 150 * 1024;
export const MAX_ANIMATION_BYTES = 3 * 1024 * 1024;
export const MAX_NAME_LENGTH = 48;

export type TValidation<T> = { ok: true; value: T } | { ok: false; error: string };

export interface IMinerDraft {
  name: string;
  rarity: string;
  number: string;
  powerWatts: string;
  ovkPerMinute: string;
  price: string;
  sprite: string;
}

export interface IGeneratorDraft {
  name: string;
  powerWatts: string;
  price: string;
  sprite: string;
}

export interface IDecorDraft {
  name: string;
  kind: string;
  price: string;
  bonus: string;
  sprite: string;
}

export interface IRackDraft {
  name: string;
  capacity: string;
  price: string;
  sprite: string;
}

export interface IMinerRecord {
  id: number | null;
  name: string;
  rarity: TMinerRarity;
  tier: number;
  power_watts: number;
  ovk_per_minute: number;
  price_ovk: number;
  image_url: string | null;
}

export interface IGeneratorRecord {
  name: string;
  tier: number;
  power_output_watts: number;
  price_ovk: number;
  image_url: string | null;
}

export interface IDecorRecord {
  name: string;
  kind: DecorKind;
  price_ovk: number;
  bonus_percent: number;
  image_url: string | null;
}

export interface IRackRecord {
  name: string;
  capacity: number;
  price_ovk: number;
  image_url: string | null;
}

function parseName(raw: string): TValidation<string> {
  const name = (raw ?? "").trim();
  if (name.length < 2) return { ok: false, error: "Название: минимум 2 символа" };
  if (name.length > MAX_NAME_LENGTH) return { ok: false, error: `Название: максимум ${MAX_NAME_LENGTH} символов` };
  return { ok: true, value: name };
}

function parseNumber(raw: string, label: string, min: number, max = Number.MAX_SAFE_INTEGER): TValidation<number> {
  const value = Number(String(raw ?? "").replace(",", ".").trim());
  if (String(raw ?? "").trim() === "" || !Number.isFinite(value)) {
    return { ok: false, error: `${label}: введите число` };
  }
  if (value < min || value > max) return { ok: false, error: `${label}: от ${min} до ${max}` };
  return { ok: true, value };
}

export function parseSprite(raw: string): TValidation<string | null> {
  const sprite = (raw ?? "").trim();
  if (!sprite) return { ok: true, value: null };
  if (/^data:image\/(png|gif|webp|jpeg);base64,[A-Za-z0-9+/=]+(#(?:frames=\d+|strip=\d+(?::\d+)?))?$/.test(sprite)) {
    const body = sprite.replace(/#.*$/, "");
    const bytes = Math.floor(((body.length - body.indexOf(",") - 1) * 3) / 4);
    const animated = /#strip=\d+/.test(sprite);
    const limit = animated ? MAX_ANIMATION_BYTES : MAX_SPRITE_BYTES;
    if (bytes > limit) {
      const size = limit >= 1024 * 1024 ? `${(limit / 1024 / 1024).toFixed(0)} МБ` : `${Math.round(limit / 1024)} КБ`;
      return { ok: false, error: animated ? `Спрайт: анимация больше ${size}` : `Спрайт: файл больше ${size}` };
    }
    return { ok: true, value: sprite };
  }
  if (/^https:\/\/[^\s"'<>]+$/i.test(sprite) || /^\/[A-Za-z0-9._\-/]+([?#]frames=\d+|#strip=\d+(?::\d+)?)?$/.test(sprite)) {
    return { ok: true, value: sprite };
  }
  return { ok: false, error: "Спрайт: https-ссылка, путь /miners/... или PNG/GIF/WEBP файл" };
}

export function rarityToTier(rarity: TMinerRarity): number {
  const index = MINER_RARITIES.indexOf(rarity);
  return Math.min(10, Math.max(1, Math.ceil(((index + 1) * 10) / MINER_RARITIES.length)));
}

export function powerToGeneratorTier(watts: number): number {
  if (!Number.isFinite(watts) || watts <= 0) return 1;
  return Math.min(10, Math.max(1, Math.ceil(Math.log10(watts) * 2 - 3)));
}

export function validateMinerDraft(d: IMinerDraft): TValidation<IMinerRecord> {
  const name = parseName(d.name);
  if (!name.ok) return name;
  if (!(MINER_RARITIES as readonly string[]).includes(d.rarity)) {
    return { ok: false, error: "Выберите редкость" };
  }
  let id: number | null = null;
  if (String(d.number ?? "").trim() !== "") {
    const n = parseNumber(d.number, "Номер", CUSTOM_MINER_MIN_ID, 100000);
    if (!n.ok) return n;
    if (!Number.isInteger(n.value)) return { ok: false, error: "Номер: целое число" };
    id = n.value;
  }
  const power = parseNumber(d.powerWatts, "Мощность W", 1, 10_000_000);
  if (!power.ok) return power;
  const income = parseNumber(d.ovkPerMinute, "Доход/мин", 0.00000001, 1e11);
  if (!income.ok) return income;
  const price = parseNumber(d.price, "Цена", 0, 1e13);
  if (!price.ok) return price;
  const sprite = parseSprite(d.sprite);
  if (!sprite.ok) return sprite;
  const rarity = d.rarity as TMinerRarity;
  return {
    ok: true,
    value: {
      id,
      name: name.value,
      rarity,
      tier: rarityToTier(rarity),
      power_watts: Math.round(power.value),
      ovk_per_minute: income.value,
      price_ovk: price.value,
      image_url: sprite.value,
    },
  };
}

export function validateGeneratorDraft(d: IGeneratorDraft): TValidation<IGeneratorRecord> {
  const name = parseName(d.name);
  if (!name.ok) return name;
  const power = parseNumber(d.powerWatts, "Мощность W", 1, 100_000_000);
  if (!power.ok) return power;
  const price = parseNumber(d.price, "Цена", 0, 1e13);
  if (!price.ok) return price;
  const sprite = parseSprite(d.sprite);
  if (!sprite.ok) return sprite;
  const watts = Math.round(power.value);
  return {
    ok: true,
    value: {
      name: name.value,
      tier: powerToGeneratorTier(watts),
      power_output_watts: watts,
      price_ovk: price.value,
      image_url: sprite.value,
    },
  };
}

export function validateDecorDraft(d: IDecorDraft): TValidation<IDecorRecord> {
  const name = parseName(d.name);
  if (!name.ok) return name;
  if (!(DECOR_KINDS as string[]).includes(d.kind)) return { ok: false, error: "Выберите слот размещения" };
  const price = parseNumber(d.price, "Цена", 0, 1e13);
  if (!price.ok) return price;
  const bonus = String(d.bonus ?? "").trim() === "" ? { ok: true as const, value: 0 } : parseNumber(d.bonus, "Бонус %", 0, 10);
  if (!bonus.ok) return bonus;
  const sprite = parseSprite(d.sprite);
  if (!sprite.ok) return sprite;
  return {
    ok: true,
    value: {
      name: name.value,
      kind: d.kind as DecorKind,
      price_ovk: price.value,
      bonus_percent: Math.round(bonus.value * 100) / 100,
      image_url: sprite.value,
    },
  };
}

export function validateRackDraft(d: IRackDraft): TValidation<IRackRecord> {
  const name = parseName(d.name);
  if (!name.ok) return name;
  const capacity = parseNumber(d.capacity, "Вместимость", MIN_RACK_CAPACITY, MAX_RACK_CAPACITY);
  if (!capacity.ok) return capacity;
  if (!Number.isInteger(capacity.value)) return { ok: false, error: "Вместимость: целое число" };
  const price = parseNumber(d.price, "Цена", 0, 1e13);
  if (!price.ok) return price;
  const sprite = parseSprite(d.sprite);
  if (!sprite.ok) return sprite;
  return {
    ok: true,
    value: {
      name: name.value,
      capacity: capacity.value,
      price_ovk: price.value,
      image_url: sprite.value,
    },
  };
}

export function makeDecorKey(kind: DecorKind, now: number = Date.now()): string {
  return `custom_${kind}_${now.toString(36)}`;
}
