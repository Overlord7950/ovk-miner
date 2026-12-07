"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { Lock } from "lucide-react";
import type { Generator } from "@/types/game";
import { UpgradeBadge } from "@/components/miners/UpgradeBadge";

function selectableProps(name: string, onSelect?: () => void) {
  if (!onSelect) return {};
  return {
    role: "button" as const,
    tabIndex: 0,
    "aria-label": `${name}: управление генератором`,
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      onSelect();
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect();
      }
    },
  };
}

interface FloorGeneratorProps {
  slotIndex: number;
  generator?: Generator;
  isUnlocked: boolean;
  animFrame: number;
  animate: boolean;
  upgradeLevel?: number | null;
  isFocused?: boolean;
  onSelect?: () => void;
}

const TIER_COLORS: Record<number, { frame: string; body: string; core: string; glow: string }> = {
  1: { frame: "#5a6a7a", body: "#3a4a5a", core: "#22c55e", glow: "rgba(34,197,94,0.5)" },
  2: { frame: "#22c55e", body: "#166534", core: "#86efac", glow: "rgba(134,239,172,0.5)" },
  3: { frame: "#3b82f6", body: "#1e40af", core: "#93c5fd", glow: "rgba(147,197,253,0.5)" },
  4: { frame: "#8b5cf6", body: "#6b21a8", core: "#c4b5fd", glow: "rgba(196,181,253,0.5)" },
  5: { frame: "#f59e0b", body: "#b45309", core: "#fcd34d", glow: "rgba(252,211,77,0.6)" },
  6: { frame: "#ef4444", body: "#b91c1c", core: "#fca5a5", glow: "rgba(252,165,165,0.5)" },
  7: { frame: "#ec4899", body: "#be185d", core: "#f9a8d4", glow: "rgba(249,168,212,0.5)" },
  8: { frame: "#14b8a6", body: "#0d9488", core: "#5eead4", glow: "rgba(94,234,212,0.5)" },
  9: { frame: "#06b6d4", body: "#0891b2", core: "#67e8f9", glow: "rgba(103,232,249,0.5)" },
  10: { frame: "#eab308", body: "#a16207", core: "#fef08a", glow: "rgba(254,240,138,0.7)" },
};

export function FloorGenerator({ slotIndex, generator, isUnlocked, animFrame, animate, upgradeLevel, isFocused, onSelect }: FloorGeneratorProps) {
  if (!isUnlocked) {
    return (
      <div className="fgen fgen-locked">
        <div className="fgen-frame">
          <Lock className="w-4 h-4 text-gray-600" />
        </div>
      </div>
    );
  }

  if (!generator) {
    return (
      <Link href="/shop" className="fgen fgen-empty">
        <div className="fgen-frame">
          <span className="fgen-plus">+</span>
        </div>
      </Link>
    );
  }

  if (generator.image_url) {
    return (
      <div
        className={cn("fgen fgen-active fgen-sprite", animate && "fgen-animate", onSelect && "fgen-selectable", isFocused && "fgen-focused")}
        title={generator.name}
        {...selectableProps(generator.name, onSelect)}
      >
        <img src={generator.image_url} alt={generator.name} className="px-sprite-img" draggable={false} />
        <UpgradeBadge level={upgradeLevel} className="fgen-upgrade-badge" />
      </div>
    );
  }

  const colors = TIER_COLORS[generator.tier] || TIER_COLORS[1];
  const hasTurbines = generator.tier >= 3;
  const hasDoubleCore = generator.tier >= 6;
  const hasOrbital = generator.tier >= 8;

  return (
    <div
      className={cn("fgen fgen-active", animate && "fgen-animate", onSelect && "fgen-selectable", isFocused && "fgen-focused")}
      title={generator.name}
      {...selectableProps(generator.name, onSelect)}
      style={{
        "--fgen-frame": colors.frame,
        "--fgen-body": colors.body,
        "--fgen-core": colors.core,
        "--fgen-glow": colors.glow,
      } as React.CSSProperties}
    >
      <div className="fgen-case">
        <div className="fgen-top">
          <div className="fgen-vent" />
          <div className="fgen-vent" />
          <div className="fgen-vent" />
        </div>
        <div className="fgen-body">
          {hasOrbital && (
            <div className="fgen-orbital">
              <div className="fgen-orbital-ring" data-spin={animate ? animFrame : 0} />
            </div>
          )}
          <div className="fgen-core-wrap">
            <div className="fgen-core" data-pulse={animate ? animFrame % 2 : 0}>
              {hasDoubleCore && <div className="fgen-core-ring" />}
            </div>
          </div>
          {hasTurbines && (
            <div className="fgen-turbines">
              <div className="fgen-turbine fgen-turb-l" data-spin={animate ? animFrame : 0} />
              <div className="fgen-turbine fgen-turb-r" data-spin={animate ? (animFrame + 2) % 4 : 0} />
            </div>
          )}
        </div>
        <div className="fgen-bottom">
          <div className="fgen-led" data-blink={animate ? animFrame % 2 : 0} />
          <div className="fgen-led" data-blink={animate ? (animFrame + 1) % 2 : 0} />
        </div>
        <div className="fgen-feet">
          <div className="fgen-foot" />
          <div className="fgen-foot" />
        </div>
      </div>
      {animate && <div className="fgen-glow-fx" />}
      <UpgradeBadge level={upgradeLevel} className="fgen-upgrade-badge" />
    </div>
  );
}
