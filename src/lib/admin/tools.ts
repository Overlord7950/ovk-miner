export type TCatalogKind = "miners" | "generators" | "decor" | "racks";

export const CATALOG_TABLES: Record<TCatalogKind, { table: string; idColumn: string; numericId: boolean }> = {
  miners: { table: "miners", idColumn: "id", numericId: true },
  generators: { table: "generators", idColumn: "id", numericId: true },
  decor: { table: "decor_items", idColumn: "key", numericId: false },
  racks: { table: "rack_items", idColumn: "id", numericId: true },
};

export interface ICatalogFieldSpec {
  key: string;
  label: string;
  type: "text" | "number" | "int";
  min?: number;
  max?: number;
  minExclusive?: boolean;
}

export const CATALOG_FIELDS: Record<TCatalogKind, ICatalogFieldSpec[]> = {
  miners: [
    { key: "name", label: "Название", type: "text", min: 1, max: 48 },
    { key: "tier", label: "Тир", type: "int", min: 1, max: 10 },
    { key: "price_ovk", label: "Цена OVK", type: "number", min: 0, max: 1e15, minExclusive: true },
    { key: "ovk_per_minute", label: "OVK/мин", type: "number", min: 0, max: 1e12, minExclusive: true },
    { key: "power_watts", label: "Мощность W", type: "int", min: 1, max: 10_000_000 },
  ],
  generators: [
    { key: "name", label: "Название", type: "text", min: 1, max: 48 },
    { key: "tier", label: "Тир", type: "int", min: 1, max: 10 },
    { key: "price_ovk", label: "Цена OVK", type: "number", min: 0, max: 1e15 },
    { key: "power_output_watts", label: "Выработка W", type: "int", min: 1, max: 1_000_000_000 },
  ],
  decor: [
    { key: "name", label: "Название", type: "text", min: 1, max: 48 },
    { key: "price_ovk", label: "Цена OVK", type: "number", min: 0, max: 1e15 },
    { key: "bonus_percent", label: "Бонус %", type: "number", min: 0, max: 10 },
  ],
  racks: [
    { key: "name", label: "Название", type: "text", min: 1, max: 48 },
    { key: "price_ovk", label: "Цена OVK", type: "number", min: 0, max: 1e15 },
    { key: "capacity", label: "Слотов", type: "int", min: 2, max: 12 },
  ],
};

export const PROTECTED_SETTING_KEYS = ["music_config"];
export const SETTING_KEY_PATTERN = /^[a-z][a-z0-9_]{1,47}$/;
export const SETTING_VALUE_MAX = 8000;
export const MAX_PLAYER_LEVEL = 1000;
export const MAX_PLAYER_EXP = 1_000_000_000_000;
export const MAX_GRANT_MINERS = 20;

export type TValidation<T> = { ok: true; value: T } | { ok: false; error: string };

export function isCatalogKind(value: unknown): value is TCatalogKind {
  return value === "miners" || value === "generators" || value === "decor" || value === "racks";
}

export function validateCatalogId(kind: TCatalogKind, raw: unknown): TValidation<string | number> {
  if (CATALOG_TABLES[kind].numericId) {
    const n = typeof raw === "number" ? raw : Number(String(raw ?? "").trim());
    if (!Number.isInteger(n) || n < 1 || n > 1_000_000) return { ok: false, error: "Некорректный ID записи" };
    return { ok: true, value: n };
  }
  const key = String(raw ?? "").trim();
  if (!/^[a-z0-9_-]{1,64}$/i.test(key)) return { ok: false, error: "Некорректный ключ записи" };
  return { ok: true, value: key };
}

export function validateCatalogPatch(
  kind: TCatalogKind,
  patch: Record<string, unknown>
): TValidation<Record<string, string | number>> {
  if (!patch || typeof patch !== "object") return { ok: false, error: "Пустое изменение" };
  const fields = CATALOG_FIELDS[kind];
  const out: Record<string, string | number> = {};
  for (const [key, raw] of Object.entries(patch)) {
    const spec = fields.find((f) => f.key === key);
    if (!spec) return { ok: false, error: `Поле «${key}» нельзя менять` };
    if (spec.type === "text") {
      const text = String(raw ?? "").trim().replace(/\s+/g, " ");
      if (text.length < (spec.min ?? 1) || text.length > (spec.max ?? 64)) {
        return { ok: false, error: `${spec.label}: длина ${spec.min ?? 1}–${spec.max ?? 64} символов` };
      }
      if (/[<>]/.test(text)) return { ok: false, error: `${spec.label}: недопустимые символы` };
      out[key] = text;
      continue;
    }
    const num = typeof raw === "number" ? raw : Number(String(raw ?? "").trim().replace(",", "."));
    if (!Number.isFinite(num)) return { ok: false, error: `${spec.label}: нужно число` };
    if (spec.type === "int" && !Number.isInteger(num)) return { ok: false, error: `${spec.label}: нужно целое число` };
    const min = spec.min ?? -Infinity;
    if (spec.minExclusive ? num <= min : num < min) {
      return { ok: false, error: `${spec.label}: должно быть ${spec.minExclusive ? "больше" : "не меньше"} ${min}` };
    }
    if (num > (spec.max ?? Infinity)) return { ok: false, error: `${spec.label}: не больше ${spec.max}` };
    out[key] = num;
  }
  if (Object.keys(out).length === 0) return { ok: false, error: "Нет изменений" };
  return { ok: true, value: out };
}

export function validateSettingKey(raw: unknown): TValidation<string> {
  const key = String(raw ?? "").trim();
  if (!SETTING_KEY_PATTERN.test(key)) {
    return { ok: false, error: "Ключ: латиница в нижнем регистре, цифры и _, 2–48 символов" };
  }
  return { ok: true, value: key };
}

export function validateSettingValue(key: string, raw: unknown): TValidation<string> {
  const value = String(raw ?? "");
  if (value.trim().length === 0) return { ok: false, error: "Значение не может быть пустым" };
  if (value.length > SETTING_VALUE_MAX) return { ok: false, error: `Значение длиннее ${SETTING_VALUE_MAX} символов` };
  const trimmed = value.trim();
  const looksJson = trimmed.startsWith("{") || trimmed.startsWith("[") || key.endsWith("_config");
  if (looksJson) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (key.endsWith("_config") && (!parsed || typeof parsed !== "object" || Array.isArray(parsed))) {
        return { ok: false, error: "Для *_config нужен JSON-объект" };
      }
      return { ok: true, value: JSON.stringify(parsed) };
    } catch {
      return { ok: false, error: "Некорректный JSON" };
    }
  }
  return { ok: true, value: trimmed };
}

export function validateProgress(levelRaw: unknown, expRaw: unknown): TValidation<{ level: number; exp: number }> {
  const level = Number(levelRaw);
  const exp = Number(expRaw);
  if (!Number.isInteger(level) || level < 1 || level > MAX_PLAYER_LEVEL) {
    return { ok: false, error: `Уровень: целое от 1 до ${MAX_PLAYER_LEVEL}` };
  }
  if (!Number.isInteger(exp) || exp < 0 || exp > MAX_PLAYER_EXP) {
    return { ok: false, error: "EXP: целое неотрицательное число" };
  }
  return { ok: true, value: { level, exp } };
}

export function validateGrant(minerRaw: unknown, countRaw: unknown): TValidation<{ minerId: number; count: number }> {
  const minerId = Number(minerRaw);
  const count = Number(countRaw);
  if (!Number.isInteger(minerId) || minerId < 1) return { ok: false, error: "Некорректный ID майнера" };
  if (!Number.isInteger(count) || count < 1 || count > MAX_GRANT_MINERS) {
    return { ok: false, error: `Количество: от 1 до ${MAX_GRANT_MINERS}` };
  }
  return { ok: true, value: { minerId, count } };
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export const BASE_MINER_MAX_ID = 100;
export const STARTER_MINER_ID = 1;

export interface ICatalogDeletePolicy {
  canDelete: boolean;
  canHide: boolean;
  reason: string | null;
}

export function getCatalogDeletePolicy(kind: TCatalogKind, id: string | number, isStarter = false): ICatalogDeletePolicy {
  if (kind === "miners") {
    const n = Number(id);
    if (n === STARTER_MINER_ID) {
      return { canDelete: false, canHide: false, reason: "Майнер №1 — стартовый: с него начинают новые игроки" };
    }
    if (Number.isInteger(n) && n <= BASE_MINER_MAX_ID) {
      return { canDelete: false, canHide: true, reason: "Базовые майнеры №1–100 держат экономику и цепочку слияний — их можно только снять с продажи" };
    }
  }
  if (kind === "generators" && isStarter) {
    return { canDelete: false, canHide: false, reason: "Стартовый генератор выдаётся новым игрокам" };
  }
  return { canDelete: true, canHide: true, reason: null };
}
