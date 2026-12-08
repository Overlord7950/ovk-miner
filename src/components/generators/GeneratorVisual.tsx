"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/context/SettingsContext";
import { PixelSprite } from "@/components/room/PixelSprite";
import { getGeneratorSpriteFrame } from "@/lib/pixel/device-sprites";
import { useAnimFrame } from "@/hooks/useAnimFrame";
import { SpriteImage } from "@/components/ui/SpriteImage";
import { resolveSpriteUrl } from "@/lib/pixel/sprite-sheet";

interface GeneratorVisualProps {
  generatorId: number;
  tier: number;
  iconKey: string;
  isActive?: boolean;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  imageUrl?: string | null;
}

function getColorScheme(tier: number): {
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
  core: string;
  dark: string;
} {
  const schemes = [
    { primary: "#64748b", secondary: "#475569", accent: "#94a3b8", glow: "rgba(148, 163, 184, 0.4)", core: "#22c55e", dark: "#334155" },
    { primary: "#22c55e", secondary: "#166534", accent: "#4ade80", glow: "rgba(74, 222, 128, 0.5)", core: "#86efac", dark: "#14532d" },
    { primary: "#3b82f6", secondary: "#1e40af", accent: "#60a5fa", glow: "rgba(96, 165, 250, 0.5)", core: "#93c5fd", dark: "#1e3a8a" },
    { primary: "#a855f7", secondary: "#7e22ce", accent: "#c084fc", glow: "rgba(192, 132, 252, 0.5)", core: "#d8b4fe", dark: "#581c87" },
    { primary: "#f59e0b", secondary: "#b45309", accent: "#fbbf24", glow: "rgba(251, 191, 36, 0.5)", core: "#fcd34d", dark: "#92400e" },
    { primary: "#ef4444", secondary: "#b91c1c", accent: "#f87171", glow: "rgba(248, 113, 113, 0.5)", core: "#fca5a5", dark: "#991b1b" },
    { primary: "#ec4899", secondary: "#be185d", accent: "#f472b6", glow: "rgba(244, 114, 182, 0.5)", core: "#f9a8d4", dark: "#9d174d" },
    { primary: "#14b8a6", secondary: "#0d9488", accent: "#2dd4bf", glow: "rgba(45, 212, 191, 0.5)", core: "#5eead4", dark: "#115e59" },
    { primary: "#06b6d4", secondary: "#0891b2", accent: "#22d3ee", glow: "rgba(34, 211, 238, 0.5)", core: "#67e8f9", dark: "#155e75" },
    { primary: "#eab308", secondary: "#a16207", accent: "#facc15", glow: "rgba(250, 204, 21, 0.6)", core: "#fef08a", dark: "#854d0e" },
  ];
  return schemes[Math.min(tier - 1, 9)];
}

export function GeneratorVisual({ generatorId, tier, iconKey, isActive = false, size = "md", className, imageUrl }: GeneratorVisualProps) {
  const { settings } = useSettings();
  const colors = useMemo(() => getColorScheme(tier), [tier]);
  const animate = isActive && settings.animations;
  const spriteUrl = resolveSpriteUrl(imageUrl);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const useSprite = spriteUrl !== null && brokenUrl !== spriteUrl;
  const animFrame = useAnimFrame(animate && !useSprite);

  const sizeClasses = {
    sm: "pgv-sm",
    md: "pgv-md",
    lg: "pgv-lg",
    xl: "pgv-xl",
  };

  if (useSprite) {
    return (
      <div className={cn("pgv-wrapper pgv-sprite", sizeClasses[size], className)}>
        <SpriteImage src={spriteUrl} animate={isActive} bob expectedAspect={0.85} onError={() => setBrokenUrl(spriteUrl)} />
      </div>
    );
  }

  return (
    <div
      className={cn("pgv-wrapper pgv-pixel", sizeClasses[size], animate && "pgv-working", className)}
      style={{ "--pgv-glow": colors.glow, "--pgv-core": colors.core } as React.CSSProperties}
    >
      <PixelSprite frame={getGeneratorSpriteFrame(tier, animFrame, true)} scale={1} className="pgv-pixel-sprite" />
      {animate && <div className="pgv-underglow" />}
    </div>
  );
}
