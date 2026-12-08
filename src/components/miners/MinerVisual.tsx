"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/context/SettingsContext";
import { isRgbLevel } from "@/lib/game/upgrades";
import { PixelSprite } from "@/components/room/PixelSprite";
import { getMinerSpriteFrame } from "@/lib/pixel/device-sprites";
import { useAnimFrame } from "@/hooks/useAnimFrame";
import { SpriteImage } from "@/components/ui/SpriteImage";
import { resolveSpriteUrl } from "@/lib/pixel/sprite-sheet";

interface MinerVisualProps {
  minerId: number;
  tier: number;
  isActive?: boolean;
  isPowerDeficit?: boolean;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  imageUrl?: string | null;
  rarity?: string | null;
  upgradeLevel?: number | null;
}

export type RarityClass =
  | "common" | "uncommon" | "rare" | "super_rare"
  | "epic" | "legendary" | "mythic" | "cosmic"
  | "divine" | "immortal" | "supreme" | "galactic";

export function getRarityClass(minerId: number): RarityClass {
  if (minerId === 100) return "galactic";
  if (minerId >= 91) return "supreme";
  if (minerId >= 82) return "immortal";
  if (minerId >= 73) return "divine";
  if (minerId >= 64) return "cosmic";
  if (minerId >= 55) return "mythic";
  if (minerId >= 46) return "legendary";
  if (minerId >= 37) return "epic";
  if (minerId >= 28) return "super_rare";
  if (minerId >= 19) return "rare";
  if (minerId >= 10) return "uncommon";
  return "common";
}

export const RARITY_CLASSES: RarityClass[] = [
  "common", "uncommon", "rare", "super_rare", "epic", "legendary",
  "mythic", "cosmic", "divine", "immortal", "supreme", "galactic",
];

export function resolveRarity(minerId: number, rarity?: string | null): RarityClass {
  if (rarity && (RARITY_CLASSES as string[]).includes(rarity)) return rarity as RarityClass;
  return getRarityClass(minerId);
}

export function getRarityLabel(rarity: RarityClass): string {
  const labels: Record<RarityClass, string> = {
    common: "Common",
    uncommon: "Uncommon",
    rare: "Rare",
    super_rare: "Super Rare",
    epic: "Epic",
    legendary: "Legendary",
    mythic: "Mythic",
    cosmic: "Cosmic",
    divine: "Divine",
    immortal: "Immortal",
    supreme: "Supreme",
    galactic: "Galactic",
  };
  return labels[rarity];
}

const RARITY_COLORS: Record<RarityClass, {
  frame: string;
  body: string;
  accent: string;
  core: string;
  glow: string;
  highlight: string;
  dark: string;
  rivet: string;
}> = {
  common: {
    frame: "#6b7280", body: "#4b5563", accent: "#9ca3af",
    core: "#22c55e", glow: "rgba(34,197,94,0.4)", highlight: "#d1d5db", dark: "#374151", rivet: "#9ca3af"
  },
  uncommon: {
    frame: "#22c55e", body: "#166534", accent: "#4ade80",
    core: "#86efac", glow: "rgba(134,239,172,0.5)", highlight: "#bbf7d0", dark: "#14532d", rivet: "#4ade80"
  },
  rare: {
    frame: "#3b82f6", body: "#1e40af", accent: "#60a5fa",
    core: "#93c5fd", glow: "rgba(147,197,253,0.5)", highlight: "#bfdbfe", dark: "#1e3a8a", rivet: "#60a5fa"
  },
  super_rare: {
    frame: "#8b5cf6", body: "#6b21a8", accent: "#a78bfa",
    core: "#c4b5fd", glow: "rgba(196,181,253,0.5)", highlight: "#ddd6fe", dark: "#581c87", rivet: "#a78bfa"
  },
  epic: {
    frame: "#d946ef", body: "#a21caf", accent: "#e879f9",
    core: "#f0abfc", glow: "rgba(240,171,252,0.5)", highlight: "#f5d0fe", dark: "#86198f", rivet: "#e879f9"
  },
  legendary: {
    frame: "#f59e0b", body: "#b45309", accent: "#fbbf24",
    core: "#fcd34d", glow: "rgba(252,211,77,0.6)", highlight: "#fef3c7", dark: "#92400e", rivet: "#fcd34d"
  },
  mythic: {
    frame: "#ef4444", body: "#b91c1c", accent: "#f87171",
    core: "#fca5a5", glow: "rgba(252,165,165,0.5)", highlight: "#fee2e2", dark: "#991b1b", rivet: "#f87171"
  },
  cosmic: {
    frame: "#06b6d4", body: "#0e7490", accent: "#22d3ee",
    core: "#67e8f9", glow: "rgba(103,232,249,0.5)", highlight: "#cffafe", dark: "#155e75", rivet: "#22d3ee"
  },
  divine: {
    frame: "#fde68a", body: "#a16207", accent: "#fef3c7",
    core: "#fef9c3", glow: "rgba(254,249,195,0.7)", highlight: "#fffbeb", dark: "#854d0e", rivet: "#fef3c7"
  },
  immortal: {
    frame: "#ec4899", body: "#be185d", accent: "#f472b6",
    core: "#f9a8d4", glow: "rgba(249,168,212,0.5)", highlight: "#fce7f3", dark: "#9d174d", rivet: "#f472b6"
  },
  supreme: {
    frame: "#0ea5e9", body: "#0369a1", accent: "#38bdf8",
    core: "#7dd3fc", glow: "rgba(125,211,252,0.6)", highlight: "#e0f2fe", dark: "#075985", rivet: "#38bdf8"
  },
  galactic: {
    frame: "#a855f7", body: "#7e22ce", accent: "#c084fc",
    core: "#e9d5ff", glow: "rgba(233,213,255,0.7)", highlight: "#f3e8ff", dark: "#6b21a8", rivet: "#c084fc"
  },
};

export function MinerVisual({ minerId, tier, isActive = false, isPowerDeficit = false, size = "md", className, imageUrl, rarity: rarityOverride, upgradeLevel }: MinerVisualProps) {
  const rgb = isRgbLevel(upgradeLevel);
  const { settings } = useSettings();
  const rarity = useMemo(() => resolveRarity(minerId, rarityOverride), [minerId, rarityOverride]);
  const colors = useMemo(() => RARITY_COLORS[rarity], [rarity]);

  const animate = isActive && settings.animations;
  const spriteUrl = resolveSpriteUrl(imageUrl);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const useSprite = spriteUrl !== null && brokenUrl !== spriteUrl;
  const animFrame = useAnimFrame(animate && !useSprite);
  const deficit = isPowerDeficit;

  const sizeClass = {
    xs: "pmv-xs",
    sm: "pmv-sm",
    md: "pmv-md",
    lg: "pmv-lg",
    xl: "pmv-xl",
  }[size];

  if (useSprite) {
    return (
      <div
        className={cn("pmv-wrapper pmv-sprite", sizeClass, deficit && "pmv-deficit", rgb && "pmv-rgb", rgb && settings.animations && "pmv-rgb-anim", className)}
        style={{ "--pmv-frame": colors.frame, "--pmv-glow": deficit ? "rgba(239,68,68,0.5)" : colors.glow } as React.CSSProperties}
      >
        <SpriteImage src={spriteUrl} animate={isActive && !deficit} bob onError={() => setBrokenUrl(spriteUrl)} />
      </div>
    );
  }

  return (
    <div
      className={cn("pmv-wrapper pmv-pixel", sizeClass, animate && "pmv-working", deficit && "pmv-deficit", rgb && "pmv-rgb", rgb && settings.animations && "pmv-rgb-anim", className)}
      style={{ "--pmv-frame": colors.frame, "--pmv-glow": deficit ? "rgba(239,68,68,0.5)" : colors.glow } as React.CSSProperties}
    >
      <PixelSprite
        frame={getMinerSpriteFrame({ minerId, tier, rarity, frame: animFrame, deficit, upgradeLevel })}
        scale={1}
        className="pmv-pixel-sprite"
      />
      {animate && <div className="pmv-underglow" />}
    </div>
  );
}
