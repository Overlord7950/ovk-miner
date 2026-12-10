export type TSocialPlatform = "telegram" | "youtube" | "x" | "discord" | "tiktok" | "other";

export const SOCIAL_PLATFORMS: { key: TSocialPlatform; label: string }[] = [
  { key: "telegram", label: "Telegram" },
  { key: "youtube", label: "YouTube" },
  { key: "x", label: "X / Twitter" },
  { key: "discord", label: "Discord" },
  { key: "tiktok", label: "TikTok" },
  { key: "other", label: "Другое" },
];

export const SOCIAL_MIGRATION = "Социальные миссии не включены. Выполните supabase/rooms-social-migration.sql";
export const SOCIAL_CLAIM_DELAY_MS = 5_000;

export interface ISocialMission {
  id: number;
  title: string;
  description: string;
  platform: TSocialPlatform;
  url: string;
  rewardOvk: number;
  rewardGems: number;
  rewardPassExp: number;
  openedAt: string | null;
  claimedAt: string | null;
}

export interface IAdminSocialMission {
  id: number;
  title: string;
  description: string;
  platform: TSocialPlatform;
  url: string;
  rewardOvk: number;
  rewardGems: number;
  rewardPassExp: number;
  isActive: boolean;
  sortOrder: number;
  claims: number;
}

export function isSocialPlatform(value: unknown): value is TSocialPlatform {
  return SOCIAL_PLATFORMS.some((p) => p.key === value);
}

export function socialPlatformLabel(value: TSocialPlatform): string {
  return SOCIAL_PLATFORMS.find((p) => p.key === value)?.label ?? "Другое";
}

export function isSafeSocialUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}
