"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/lib/admin/session";
import { getServiceSupabase } from "@/lib/admin/service";
import { CATALOG_TABLES, isCatalogKind, validateCatalogId } from "@/lib/admin/tools";
import { MAX_SHEET_FRAMES, parseFramesHint, withFramesHint } from "@/lib/pixel/sprite-sheet";
import {
  makeDecorKey,
  parseSprite,
  validateDecorDraft,
  validateGeneratorDraft,
  validateMinerDraft,
  validateRackDraft,
  type IDecorDraft,
  type IGeneratorDraft,
  type IMinerDraft,
  type IRackDraft,
} from "@/lib/admin/catalog";
import { CUSTOM_MINER_MIN_ID } from "@/lib/game/showcase";

export interface IAdminCreateResult {
  success: boolean;
  error?: string;
  message?: string;
}

export interface IAdminCatalogRow {
  id: string;
  name: string;
  detail: string;
  price: number;
  image_url: string | null;
  fields?: Record<string, string>;
  active?: boolean;
}

export interface IAdminCatalog {
  miners: IAdminCatalogRow[];
  generators: IAdminCatalogRow[];
  decor: IAdminCatalogRow[];
  racks: IAdminCatalogRow[];
  nextMinerId: number;
  error?: string;
}

const MIGRATION_HINT = "Выполните supabase/admin-catalog-migration.sql в Supabase SQL Editor";

function describeDbError(error: { code?: string; message?: string } | null): string {
  if (!error) return "Неизвестная ошибка БД";
  if (error.code === "42P01" || error.code === "PGRST205") return `Таблица не найдена. ${MIGRATION_HINT}`;
  if (error.code === "42703" || error.code === "PGRST204") return `Нет нужной колонки. ${MIGRATION_HINT}`;
  if (error.code === "23505") return "Запись с таким номером/ключом уже существует";
  if (error.code === "23514") return "Значение не прошло проверку БД (CHECK)";
  if (error.code === "42501") return "Нет прав на запись. Проверьте SUPABASE_SERVICE_ROLE_KEY";
  return `Ошибка БД (${error.code ?? "?"}): ${error.message ?? ""}`;
}

function revalidateGame() {
  revalidatePath("/shop");
  revalidatePath("/office");
  revalidatePath("/admin");
}

async function nextId(table: "miners" | "generators", min: number): Promise<number> {
  const supabase = getServiceSupabase();
  const { data } = await supabase.from(table).select("id").order("id", { ascending: false }).limit(1);
  const top = Number(data?.[0]?.id ?? 0);
  return Math.max(min, top + 1);
}

export async function getAdminCatalog(): Promise<IAdminCatalog | null> {
  const session = await getAdminSession();
  if (!session) return null;

  const supabase = getServiceSupabase();
  const [miners, generators, decor, racks, nextMinerId] = await Promise.all([
    supabase.from("miners").select("*").gte("id", CUSTOM_MINER_MIN_ID).order("id", { ascending: false }).limit(20),
    supabase.from("generators").select("*").order("id", { ascending: false }).limit(20),
    supabase.from("decor_items").select("*").order("sort_order", { ascending: false }).limit(20),
    supabase.from("rack_items").select("*").order("id", { ascending: false }).limit(20),
    nextId("miners", CUSTOM_MINER_MIN_ID),
  ]);

  const firstError = [miners.error, generators.error, decor.error, racks.error].find(Boolean) ?? null;

  return {
    miners: (miners.data ?? []).map((m) => ({
      id: String(m.id),
      name: m.name,
      detail: `#${m.id} · ${m.rarity ?? `T${m.tier}`} · ${m.power_watts}W · ${Number(m.ovk_per_minute)}/мин`,
      price: Number(m.price_ovk),
      image_url: m.image_url ?? null,
      active: m.is_active !== false,
      fields: {
        name: String(m.name ?? ""),
        rarity: String(m.rarity ?? "common"),
        number: "",
        powerWatts: String(m.power_watts ?? ""),
        ovkPerMinute: String(m.ovk_per_minute ?? ""),
        price: String(m.price_ovk ?? ""),
        sprite: String(m.image_url ?? ""),
      },
    })),
    generators: (generators.data ?? []).map((g) => ({
      id: String(g.id),
      name: g.name,
      detail: `#${g.id} · T${g.tier} · ${g.power_output_watts}W`,
      price: Number(g.price_ovk),
      image_url: g.image_url ?? null,
      active: g.is_active !== false,
    })),
    decor: (decor.data ?? []).map((d) => ({
      id: d.key,
      name: d.name,
      detail: `${d.kind} · +${Number(d.bonus_percent)}%`,
      price: Number(d.price_ovk),
      image_url: d.image_url ?? null,
      active: d.is_active !== false,
    })),
    racks: (racks.data ?? []).map((r) => ({
      id: String(r.id),
      name: r.name,
      detail: `#${r.id} · ${r.capacity} мест`,
      price: Number(r.price_ovk),
      image_url: r.image_url ?? null,
      active: r.is_active !== false,
    })),
    nextMinerId,
    error: firstError ? describeDbError(firstError) : undefined,
  };
}

export async function createMinerItem(draft: IMinerDraft): Promise<IAdminCreateResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Unauthorized" };

  const parsed = validateMinerDraft(draft);
  if (!parsed.ok) return { success: false, error: parsed.error };

  const { id, ...record } = parsed.value;
  const minerId = id ?? (await nextId("miners", CUSTOM_MINER_MIN_ID));

  const supabase = getServiceSupabase();
  const { error } = await supabase.from("miners").insert({
    id: minerId,
    ...record,
    is_active: true,
  });
  if (error) return { success: false, error: describeDbError(error) };

  revalidateGame();
  return { success: true, message: `Майнер «${record.name}» (#${minerId}) добавлен в магазин` };
}

export async function createGeneratorItem(draft: IGeneratorDraft): Promise<IAdminCreateResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Unauthorized" };

  const parsed = validateGeneratorDraft(draft);
  if (!parsed.ok) return { success: false, error: parsed.error };

  const supabase = getServiceSupabase();
  const id = await nextId("generators", 1);
  const { error } = await supabase.from("generators").insert({
    id,
    ...parsed.value,
    is_starter: false,
    icon_key: "custom",
  });
  if (error) return { success: false, error: describeDbError(error) };

  revalidateGame();
  return { success: true, message: `Генератор «${parsed.value.name}» (#${id}) добавлен в магазин` };
}

export async function createDecorItem(draft: IDecorDraft): Promise<IAdminCreateResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Unauthorized" };

  const parsed = validateDecorDraft(draft);
  if (!parsed.ok) return { success: false, error: parsed.error };

  const supabase = getServiceSupabase();
  const { data: top } = await supabase
    .from("decor_items")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1);
  const sortOrder = Number(top?.[0]?.sort_order ?? 0) + 1;

  const { error } = await supabase.from("decor_items").insert({
    key: makeDecorKey(parsed.value.kind),
    ...parsed.value,
    description: null,
    sort_order: sortOrder,
  });
  if (error) return { success: false, error: describeDbError(error) };

  revalidateGame();
  return { success: true, message: `Декор «${parsed.value.name}» добавлен в магазин` };
}

export async function createRackItem(draft: IRackDraft): Promise<IAdminCreateResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Unauthorized" };

  const parsed = validateRackDraft(draft);
  if (!parsed.ok) return { success: false, error: parsed.error };

  const supabase = getServiceSupabase();
  const { data: top } = await supabase
    .from("rack_items")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1);
  const sortOrder = Number(top?.[0]?.sort_order ?? 0) + 1;

  const { error } = await supabase.from("rack_items").insert({
    ...parsed.value,
    sort_order: sortOrder,
  });
  if (error) return { success: false, error: describeDbError(error) };

  revalidateGame();
  return { success: true, message: `Стеллаж «${parsed.value.name}» (${parsed.value.capacity} мест) добавлен` };
}

export async function adminSetSpriteFrames(kind: unknown, rawId: unknown, rawFrames: unknown): Promise<IAdminCreateResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Unauthorized" };
  if (!isCatalogKind(kind)) return { success: false, error: "Неизвестный тип позиции" };
  const id = validateCatalogId(kind, rawId);
  if (!id.ok) return { success: false, error: id.error };
  const frames = rawFrames === null || rawFrames === "" ? null : Number(rawFrames);
  if (frames !== null && (!Number.isInteger(frames) || frames < 1 || frames > MAX_SHEET_FRAMES)) {
    return { success: false, error: `Кадров: от 1 до ${MAX_SHEET_FRAMES} или авто` };
  }
  const { table, idColumn } = CATALOG_TABLES[kind];
  const supabase = getServiceSupabase();
  const { data, error } = await supabase.from(table).select("image_url").eq(idColumn, id.value).maybeSingle();
  if (error) return { success: false, error: describeDbError(error) };
  if (!data) return { success: false, error: "Позиция не найдена" };
  const current = String((data as { image_url?: string | null }).image_url ?? "");
  if (!current) return { success: false, error: "У позиции нет спрайта" };
  const next = withFramesHint(current, frames);
  const checked = parseSprite(next);
  if (!checked.ok) return { success: false, error: checked.error };
  const { error: updateError } = await supabase.from(table).update({ image_url: checked.value }).eq(idColumn, id.value);
  if (updateError) return { success: false, error: describeDbError(updateError) };
  revalidateGame();
  return { success: true, message: frames === null ? "Кадры: автоопределение" : `Кадров в спрайт-листе: ${frames}` };
}

export async function adminSetSprite(kind: unknown, rawId: unknown, rawSprite: unknown): Promise<IAdminCreateResult> {
  const session = await getAdminSession();
  if (!session) return { success: false, error: "Unauthorized" };
  if (!isCatalogKind(kind)) return { success: false, error: "Неизвестный тип позиции" };
  const id = validateCatalogId(kind, rawId);
  if (!id.ok) return { success: false, error: id.error };
  if (typeof rawSprite !== "string") return { success: false, error: "Спрайт: неверный формат" };
  const sprite = parseSprite(rawSprite);
  if (!sprite.ok) return { success: false, error: sprite.error };
  const { table, idColumn } = CATALOG_TABLES[kind];
  const supabase = getServiceSupabase();
  const { data, error } = await supabase.from(table).update({ image_url: sprite.value }).eq(idColumn, id.value).select(idColumn);
  if (error) return { success: false, error: describeDbError(error) };
  if (!data || data.length === 0) return { success: false, error: "Позиция не найдена" };
  revalidateGame();
  const frames = parseFramesHint(sprite.value);
  return {
    success: true,
    message: sprite.value === null ? "Спрайт убран — будет встроенный" : frames && frames > 1 ? `Спрайт сохранён: ${frames} кадр.` : "Спрайт сохранён",
  };
}
