"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { useSettings } from "@/context/SettingsContext";

interface GeneratorVisualProps {
  generatorId: number;
  tier: number;
  iconKey: string;
  isActive?: boolean;
  size?: "sm" | "md" | "lg";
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

  const sizeClasses = {
    sm: "pgv-sm",
    md: "pgv-md",
    lg: "pgv-lg",
  };

  const hasTurbines = tier >= 3;
  const hasDoubleCore = tier >= 5;
  const hasOrbital = tier >= 7;
  const isUltimate = tier === 10;

  if (imageUrl) {
    return (
      <div className={cn("pgv-wrapper pgv-sprite", sizeClasses[size], className)}>
        <img src={imageUrl} alt="" className={cn("px-sprite-img", animate && "px-sprite-bob")} draggable={false} />
      </div>
    );
  }

  return (
    <div
      className={cn("pgv-wrapper", sizeClasses[size], className)}
      style={{
        "--pgv-primary": colors.primary,
        "--pgv-secondary": colors.secondary,
        "--pgv-accent": colors.accent,
        "--pgv-glow": colors.glow,
        "--pgv-core": colors.core,
        "--pgv-dark": colors.dark,
      } as React.CSSProperties}
    >
      <div className={cn("pgv-gen", animate && "pgv-active")}>
        <div className="pgv-frame">
          <div className="pgv-frame-top" />
          <div className="pgv-frame-side pgv-frame-left" />
          <div className="pgv-frame-side pgv-frame-right" />
        </div>

        <div className="pgv-body">
          <div className="pgv-top-section">
            <div className="pgv-vent-row">
              <div className="pgv-vent" />
              <div className="pgv-vent" />
              <div className="pgv-vent" />
            </div>
          </div>

          <div className="pgv-core-section">
            {hasOrbital && (
              <div className={cn("pgv-orbital", animate && "pgv-orbital-spin")}>
                <div className="pgv-orbital-ring" />
                {isUltimate && <div className="pgv-orbital-ring pgv-orbital-ring-2" />}
              </div>
            )}

            <div className={cn("pgv-core", animate && "pgv-core-pulse")}>
              <div className="pgv-core-inner" />
              {hasDoubleCore && <div className="pgv-core-ring" />}
            </div>

            {hasTurbines && (
              <div className="pgv-turbines">
                <div className={cn("pgv-turbine pgv-turbine-l", animate && "pgv-turbine-spin")} />
                <div className={cn("pgv-turbine pgv-turbine-r", animate && "pgv-turbine-spin-rev")} />
              </div>
            )}
          </div>

          <div className="pgv-bottom-section">
            <div className="pgv-panel">
              <div className="pgv-panel-vent" />
            </div>
            <div className="pgv-wheels">
              <div className="pgv-wheel" />
              <div className="pgv-wheel" />
            </div>
          </div>
        </div>

        <div className="pgv-led-strip">
          <div className={cn("pgv-led", animate && "pgv-led-blink")} />
          <div className={cn("pgv-led", animate && "pgv-led-blink-alt")} />
          <div className={cn("pgv-led", animate && "pgv-led-blink")} />
        </div>

        {animate && <div className="pgv-glow-fx" />}
      </div>
    </div>
  );
}
