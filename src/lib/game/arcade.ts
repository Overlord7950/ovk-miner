import type { ActiveBoost } from "@/types/game";
import { MAX_BOOST_PERCENT } from "./economy";

export type ArcadeGameKey = "stacker" | "catcher";

export interface ArcadeGameConfig {
  key: ArcadeGameKey;
  title: string;
  tagline: string;
  controls: string;
  maxScore: number;
  maxRate: number;
  minSeconds: number;
  targetScore: number;
  durationSeconds?: number;
}

export const MAX_BOOST_PER_RUN = 5;
export const BOOST_DURATION_MS = 24 * 60 * 60 * 1000;

export const ARCADE_GAMES: Record<ArcadeGameKey, ArcadeGameConfig> = {
  stacker: {
    key: "stacker",
    title: "Hash Stacker",
    tagline: "Собери башню из хеш-блоков — чем выше, тем мощнее буст",
    controls: "Клик / тап / пробел — уронить блок",
    maxScore: 60,
    maxRate: 1.5,
    minSeconds: 3,
    targetScore: 25,
  },
  catcher: {
    key: "catcher",
    title: "Coin Catcher",
    tagline: "Лови OVK-монеты тележкой и уворачивайся от вирусов",
    controls: "← → / A D / касание — двигать тележку",
    maxScore: 150,
    maxRate: 4,
    minSeconds: 40,
    targetScore: 80,
    durationSeconds: 45,
  },
};

export function isArcadeGameKey(value: string): value is ArcadeGameKey {
  return Object.prototype.hasOwnProperty.call(ARCADE_GAMES, value);
}

export function previewBoostPercent(gameKey: ArcadeGameKey, score: number): number {
  const cfg = ARCADE_GAMES[gameKey];
  const ratio = Math.min(Math.max(score, 0) / cfg.targetScore, 1);
  return Math.round(ratio * MAX_BOOST_PER_RUN * 100) / 100;
}

export function getActiveBoosts(boosts: ActiveBoost[], now = Date.now()): ActiveBoost[] {
  return boosts.filter((b) => new Date(b.boost_expires_at).getTime() > now);
}

export function getTotalBoostPercent(boosts: ActiveBoost[], now = Date.now()): number {
  const total = getActiveBoosts(boosts, now).reduce((sum, b) => sum + Number(b.boost_percent), 0);
  return Math.min(total, MAX_BOOST_PERCENT);
}

export function getNextBoostExpiry(boosts: ActiveBoost[], now = Date.now()): number | null {
  const active = getActiveBoosts(boosts, now);
  if (active.length === 0) return null;
  return Math.min(...active.map((b) => new Date(b.boost_expires_at).getTime())) - now;
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}
