import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_MUSIC_CONFIG, isMusicPreset, parseMusicConfig, type IMusicConfig } from "./music-config";

export const MUSIC_SETTING_KEY = "music_config";

interface IDbError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

export interface IMusicStoreResult {
  config: IMusicConfig | null;
  error: IDbError | null;
}

type TDb = SupabaseClient;

const MISSING_COLUMN = new Set(["42703", "PGRST204"]);

export function isMissingColumnError(error: IDbError | null | undefined): boolean {
  return Boolean(error && MISSING_COLUMN.has(error.code ?? ""));
}

export function musicConfigFromColumns(row: { music_preset?: unknown; custom_audio_url?: unknown } | null | undefined): IMusicConfig {
  if (!row) return { ...DEFAULT_MUSIC_CONFIG };
  return {
    preset: isMusicPreset(row.music_preset) ? row.music_preset : DEFAULT_MUSIC_CONFIG.preset,
    customUrl: typeof row.custom_audio_url === "string" ? row.custom_audio_url : "",
  };
}

async function readColumns(db: TDb): Promise<IMusicStoreResult> {
  const { data, error } = await db.from("game_settings").select("music_preset, custom_audio_url").limit(1);
  if (error) return { config: null, error };
  const row = Array.isArray(data) && data.length > 0 ? (data[0] as { music_preset?: unknown; custom_audio_url?: unknown }) : null;
  return { config: row ? musicConfigFromColumns(row) : null, error: null };
}

export async function readMusicConfig(db: TDb): Promise<IMusicStoreResult> {
  const { data, error } = await db.from("game_settings").select("value").eq("key", MUSIC_SETTING_KEY).maybeSingle();
  if (!error) {
    const value = (data as { value?: unknown } | null)?.value;
    if (typeof value === "string" && value.trim()) return { config: parseMusicConfig(value), error: null };
    const cols = await readColumns(db);
    return cols.error ? { config: null, error: null } : cols;
  }
  if (!isMissingColumnError(error)) return { config: null, error };
  return readColumns(db);
}

async function writeColumns(db: TDb, config: IMusicConfig): Promise<IMusicStoreResult> {
  const values = { music_preset: config.preset, custom_audio_url: config.customUrl };
  const updated = await db
    .from("game_settings")
    .update(values)
    .not("music_preset", "is", null)
    .select("music_preset, custom_audio_url");
  if (updated.error) return { config: null, error: updated.error };
  if (Array.isArray(updated.data) && updated.data.length > 0) {
    return { config: musicConfigFromColumns(updated.data[0] as { music_preset?: unknown; custom_audio_url?: unknown }), error: null };
  }
  const inserted = await db.from("game_settings").insert(values).select("music_preset, custom_audio_url");
  if (inserted.error) return { config: null, error: inserted.error };
  const row = Array.isArray(inserted.data) ? inserted.data[0] : null;
  return { config: musicConfigFromColumns(row as { music_preset?: unknown; custom_audio_url?: unknown } | null), error: null };
}

export async function writeMusicConfig(db: TDb, config: IMusicConfig): Promise<IMusicStoreResult> {
  const value = JSON.stringify(config);
  const withTime = await db
    .from("game_settings")
    .upsert({ key: MUSIC_SETTING_KEY, value, updated_at: new Date().toISOString() }, { onConflict: "key" })
    .select("value");
  if (!withTime.error) return { config, error: null };
  if (!isMissingColumnError(withTime.error)) return { config: null, error: withTime.error };

  const plain = await db
    .from("game_settings")
    .upsert({ key: MUSIC_SETTING_KEY, value }, { onConflict: "key" })
    .select("value");
  if (!plain.error) return { config, error: null };
  if (!isMissingColumnError(plain.error)) return { config: null, error: plain.error };

  return writeColumns(db, config);
}
