// Глобальная конфигурация музыки (game_settings.key = 'music_config').
// Хранится как JSON-строка в колонке value; пишет только админ через service_role.

export const MUSIC_PRESETS = ["chiptune1", "chiptune2", "ambient", "arcade", "custom"] as const;

export type TMusicPreset = (typeof MUSIC_PRESETS)[number];

export interface IMusicConfig {
  preset: TMusicPreset;
  customUrl: string;
}

export const DEFAULT_MUSIC_CONFIG: IMusicConfig = { preset: "chiptune1", customUrl: "" };

export const MAX_CUSTOM_URL_LENGTH = 2048;

export function isMusicPreset(value: unknown): value is TMusicPreset {
  return typeof value === "string" && (MUSIC_PRESETS as readonly string[]).includes(value);
}

/** Accepts only absolute http(s) URLs — the value ends up as <audio src> for every player. */
export function isValidAudioUrl(value: string): boolean {
  if (value.length > MAX_CUSTOM_URL_LENGTH) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export type TMusicConfigValidation =
  | { ok: true; config: IMusicConfig }
  | { ok: false; error: string };

/** Validates untrusted input coming from the admin client (server actions accept any payload). */
export function validateMusicConfigInput(preset: unknown, customUrl: unknown): TMusicConfigValidation {
  if (!isMusicPreset(preset)) {
    return { ok: false, error: "Invalid preset" };
  }
  if (customUrl !== undefined && customUrl !== null && typeof customUrl !== "string") {
    return { ok: false, error: "Custom URL must be a string" };
  }

  const url = (customUrl ?? "").trim();

  if (preset === "custom") {
    if (!url) {
      return { ok: false, error: "Custom URL required for custom preset" };
    }
    if (!isValidAudioUrl(url)) {
      return { ok: false, error: "Custom URL must be a valid http(s) link" };
    }
    return { ok: true, config: { preset, customUrl: url } };
  }

  // Для встроенных пресетов URL не используется — сохраняем только корректный, иначе пусто
  return { ok: true, config: { preset, customUrl: url && isValidAudioUrl(url) ? url : "" } };
}

/** Parses the stored JSON value, falling back to defaults on any malformed field. */
export function parseMusicConfig(raw: string | null | undefined): IMusicConfig {
  if (!raw) return { ...DEFAULT_MUSIC_CONFIG };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_MUSIC_CONFIG };
    const preset = isMusicPreset(parsed.preset) ? parsed.preset : DEFAULT_MUSIC_CONFIG.preset;
    const customUrl = typeof parsed.customUrl === "string" ? parsed.customUrl : "";
    return { preset, customUrl };
  } catch {
    return { ...DEFAULT_MUSIC_CONFIG };
  }
}
