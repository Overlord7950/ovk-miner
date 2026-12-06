"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/context/SettingsContext";

interface MinerVisualProps {
  minerId: number;
  tier: number;
  isActive?: boolean;
  isPowerDeficit?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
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
}> = {
  common: {
    frame: "#6b7280", body: "#4b5563", accent: "#9ca3af",
    core: "#22c55e", glow: "rgba(34,197,94,0.4)", highlight: "#d1d5db"
  },
  uncommon: {
    frame: "#22c55e", body: "#166534", accent: "#4ade80",
    core: "#86efac", glow: "rgba(134,239,172,0.5)", highlight: "#bbf7d0"
  },
  rare: {
    frame: "#3b82f6", body: "#1e40af", accent: "#60a5fa",
    core: "#93c5fd", glow: "rgba(147,197,253,0.5)", highlight: "#bfdbfe"
  },
  super_rare: {
    frame: "#8b5cf6", body: "#6b21a8", accent: "#a78bfa",
    core: "#c4b5fd", glow: "rgba(196,181,253,0.5)", highlight: "#ddd6fe"
  },
  epic: {
    frame: "#d946ef", body: "#a21caf", accent: "#e879f9",
    core: "#f0abfc", glow: "rgba(240,171,252,0.5)", highlight: "#f5d0fe"
  },
  legendary: {
    frame: "#f59e0b", body: "#b45309", accent: "#fbbf24",
    core: "#fcd34d", glow: "rgba(252,211,77,0.6)", highlight: "#fef3c7"
  },
  mythic: {
    frame: "#ef4444", body: "#b91c1c", accent: "#f87171",
    core: "#fca5a5", glow: "rgba(252,165,165,0.5)", highlight: "#fee2e2"
  },
  cosmic: {
    frame: "#06b6d4", body: "#0e7490", accent: "#22d3ee",
    core: "#67e8f9", glow: "rgba(103,232,249,0.5)", highlight: "#cffafe"
  },
  divine: {
    frame: "#fde68a", body: "#a16207", accent: "#fef3c7",
    core: "#fef9c3", glow: "rgba(254,249,195,0.7)", highlight: "#fffbeb"
  },
  immortal: {
    frame: "#ec4899", body: "#be185d", accent: "#f472b6",
    core: "#f9a8d4", glow: "rgba(249,168,212,0.5)", highlight: "#fce7f3"
  },
  supreme: {
    frame: "#0ea5e9", body: "#0369a1", accent: "#38bdf8",
    core: "#7dd3fc", glow: "rgba(125,211,252,0.6)", highlight: "#e0f2fe"
  },
  galactic: {
    frame: "#a855f7", body: "#7e22ce", accent: "#c084fc",
    core: "#e9d5ff", glow: "rgba(233,213,255,0.7)", highlight: "#f3e8ff"
  },
};

function FrontMiner({ colors, animate, deficit, minerId }: {
  colors: typeof RARITY_COLORS.common;
  animate: boolean;
  deficit: boolean;
  minerId: number;
}) {
  const variant = minerId % 9;
  const hasDoubleFan = minerId > 27;
  const hasGlowCore = minerId > 45;
  const hasOrbitalRing = minerId > 72;
  const isUltimate = minerId === 100;

  return (
    <div
      className={cn("pfm", animate && "pfm-active")}
      style={{
        "--pfm-frame": colors.frame,
        "--pfm-body": colors.body,
        "--pfm-accent": colors.accent,
        "--pfm-core": deficit ? "#ef4444" : colors.core,
        "--pfm-glow": deficit ? "rgba(239,68,68,0.5)" : colors.glow,
        "--pfm-highlight": colors.highlight,
      } as React.CSSProperties}
    >
      <div className="pfm-frame">
        <div className="pfm-corner pfm-corner-tl" />
        <div className="pfm-corner pfm-corner-tr" />
        <div className="pfm-corner pfm-corner-bl" />
        <div className="pfm-corner pfm-corner-br" />

        <div className="pfm-edge pfm-edge-t" />
        <div className="pfm-edge pfm-edge-b" />
        <div className="pfm-edge pfm-edge-l" />
        <div className="pfm-edge pfm-edge-r" />
      </div>

      <div className="pfm-body">
        <div className="pfm-panel">
          {variant < 3 && <div className="pfm-panel-lines" />}
          {variant >= 3 && variant < 6 && <div className="pfm-panel-grid" />}
          {variant >= 6 && <div className="pfm-panel-hex" />}
        </div>

        <div className="pfm-core-area">
          {hasOrbitalRing && (
            <div className={cn("pfm-orbital", animate && !deficit && "pfm-orbital-spin")}>
              <div className="pfm-orbital-ring" />
              {isUltimate && <div className="pfm-orbital-ring pfm-orbital-ring-2" />}
            </div>
          )}

          {hasGlowCore ? (
            <div className={cn("pfm-glow-core", animate && !deficit && "pfm-core-pulse")}>
              <div className="pfm-core-inner" />
              <div className="pfm-core-rays" />
            </div>
          ) : hasDoubleFan ? (
            <div className="pfm-dual-fans">
              <div className={cn("pfm-fan pfm-fan-l", animate && !deficit && "pfm-fan-spin")} />
              <div className={cn("pfm-fan pfm-fan-r", animate && !deficit && "pfm-fan-spin-reverse")} />
            </div>
          ) : (
            <div className={cn("pfm-fan pfm-fan-single", animate && !deficit && "pfm-fan-spin")} />
          )}
        </div>

        <div className="pfm-vents">
          <div className="pfm-vent" />
          <div className="pfm-vent" />
          <div className="pfm-vent" />
        </div>
      </div>

      <div className="pfm-leds">
        <div className={cn("pfm-led", animate && !deficit && "pfm-led-blink")} />
        <div className={cn("pfm-led pfm-led-2", animate && !deficit && "pfm-led-blink-delay")} />
        {hasDoubleFan && <div className={cn("pfm-led pfm-led-3", animate && !deficit && "pfm-led-blink")} />}
      </div>

      {animate && !deficit && <div className="pfm-glow-effect" />}
    </div>
  );
}

export function MinerVisual({ minerId, tier, isActive = false, isPowerDeficit = false, size = "md", className }: MinerVisualProps) {
  const { settings } = useSettings();
  const rarity = useMemo(() => getRarityClass(minerId), [minerId]);
  const colors = useMemo(() => RARITY_COLORS[rarity], [rarity]);

  const animate = isActive && settings.animations;
  const deficit = isPowerDeficit;

  const sizeClass = {
    xs: "pfm-xs",
    sm: "pfm-sm",
    md: "pfm-md",
    lg: "pfm-lg",
  }[size];

  return (
    <div className={cn("pfm-wrapper", sizeClass, className)}>
      <FrontMiner colors={colors} animate={animate} deficit={deficit} minerId={minerId} />
    </div>
  );
}
