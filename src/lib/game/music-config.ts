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

  return { ok: true, config: { preset, customUrl: url && isValidAudioUrl(url) ? url : "" } };
}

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
