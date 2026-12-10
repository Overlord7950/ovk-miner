"use server";

import { revalidatePath } from "next/cache";
import { getVerifiedAdmin } from "@/lib/admin/guard";
import { getServiceSupabase } from "@/lib/admin/service";
import {
  SOCIAL_MIGRATION,
  isSafeSocialUrl,
  isSocialPlatform,
  type IAdminSocialMission,
  type TSocialPlatform,
} from "@/lib/game/social";

export interface IAdminSocialResult {
  success: boolean;
  message?: string;
  error?: string;
}

export interface IAdminSocialDraft {
  id: number | null;
  title: string;
  description: string;
  platform: TSocialPlatform;
  url: string;
  rewardOvk: number;
  rewardGems: number;
  rewardPassExp: number;
  isActive: boolean;
  sortOrder: number;
}

function dbError(error: { code?: string; message?: string }, fallback: string): string {
  if (["42P01", "PGRST205", "42703", "PGRST204"].includes(error.code ?? "")) return SOCIAL_MIGRATION;
  return error.message || fallback;
}

function nonNegative(value: unknown, integer: boolean): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return integer ? Math.floor(n) : Math.round(n * 1e8) / 1e8;
}

export async function adminListSocialMissions(): Promise<{ rows: IAdminSocialMission[]; error?: string }> {
  if (!(await getVerifiedAdmin())) return { rows: [], error: "Нет доступа" };
  const supabase = getServiceSupabase();
  const { data, error } = await supabase
    .from("social_missions")
    .select("id, title, description, platform, url, reward_ovk, reward_gems, reward_pass_exp, is_active, sort_order")
    .order("sort_order")
    .order("id");
  if (error) return { rows: [], error: dbError(error, "Не удалось загрузить миссии") };
  const { data: claims } = await supabase.from("user_social_missions").select("mission_id").not("claimed_at", "is", null);
  const counts = new Map<number, number>();
  for (const c of (claims ?? []) as { mission_id: number }[]) {
    counts.set(Number(c.mission_id), (counts.get(Number(c.mission_id)) ?? 0) + 1);
  }
  return {
    rows: ((data ?? []) as Record<string, unknown>[]).map((r) => ({
      id: Number(r.id),
      title: String(r.title ?? ""),
      description: String(r.description ?? ""),
      platform: isSocialPlatform(r.platform) ? r.platform : "other",
      url: String(r.url ?? ""),
      rewardOvk: Number(r.reward_ovk ?? 0),
      rewardGems: Number(r.reward_gems ?? 0),
      rewardPassExp: Number(r.reward_pass_exp ?? 0),
      isActive: Boolean(r.is_active),
      sortOrder: Number(r.sort_order ?? 0),
      claims: counts.get(Number(r.id)) ?? 0,
    })),
  };
}

export async function adminSaveSocialMission(draft: IAdminSocialDraft): Promise<IAdminSocialResult> {
  if (!(await getVerifiedAdmin())) return { success: false, error: "Нет доступа" };
  const title = String(draft.title ?? "").trim();
  const url = String(draft.url ?? "").trim();
  if (title.length < 1 || title.length > 80) return { success: false, error: "Название: от 1 до 80 символов" };
  if (!isSafeSocialUrl(url)) return { success: false, error: "Ссылка должна начинаться с https:// или http://" };
  if (!isSocialPlatform(draft.platform)) return { success: false, error: "Неизвестная платформа" };
  const row = {
    title,
    description: String(draft.description ?? "").trim().slice(0, 300),
    platform: draft.platform,
    url,
    reward_ovk: nonNegative(draft.rewardOvk, false),
    reward_gems: nonNegative(draft.rewardGems, true),
    reward_pass_exp: nonNegative(draft.rewardPassExp, true),
    is_active: Boolean(draft.isActive),
    sort_order: Math.floor(Number(draft.sortOrder) || 0),
    updated_at: new Date().toISOString(),
  };
  const supabase = getServiceSupabase();
  const { error } =
    draft.id !== null && Number.isInteger(draft.id) && draft.id > 0
      ? await supabase.from("social_missions").update(row).eq("id", draft.id)
      : await supabase.from("social_missions").insert(row);
  if (error) return { success: false, error: dbError(error, "Не удалось сохранить миссию") };
  revalidatePath("/missions");
  return { success: true, message: draft.id ? "Миссия обновлена" : "Миссия создана" };
}

export async function adminToggleSocialMission(id: number, active: boolean): Promise<IAdminSocialResult> {
  if (!(await getVerifiedAdmin())) return { success: false, error: "Нет доступа" };
  if (!Number.isInteger(id) || id <= 0) return { success: false, error: "Миссия не найдена" };
  const { error } = await getServiceSupabase()
    .from("social_missions")
    .update({ is_active: Boolean(active), updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { success: false, error: dbError(error, "Не удалось изменить миссию") };
  revalidatePath("/missions");
  return { success: true, message: active ? "Миссия включена" : "Миссия выключена" };
}

export async function adminDeleteSocialMission(id: number): Promise<IAdminSocialResult> {
  if (!(await getVerifiedAdmin())) return { success: false, error: "Нет доступа" };
  if (!Number.isInteger(id) || id <= 0) return { success: false, error: "Миссия не найдена" };
  const { error } = await getServiceSupabase().from("social_missions").delete().eq("id", id);
  if (error) return { success: false, error: dbError(error, "Не удалось удалить миссию") };
  revalidatePath("/missions");
  return { success: true, message: "Миссия удалена" };
}
