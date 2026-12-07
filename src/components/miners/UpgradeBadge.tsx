"use client";

import { cn } from "@/lib/utils";
import { clampUpgradeLevel, isRgbLevel } from "@/lib/game/upgrades";

interface UpgradeBadgeProps {
  level: unknown;
  className?: string;
  showZero?: boolean;
}

export function UpgradeBadge({ level, className, showZero = false }: UpgradeBadgeProps) {
  const value = clampUpgradeLevel(level);
  if (value === 0 && !showZero) return null;
  const rgb = isRgbLevel(value);
  return (
    <span className={cn("px-upgrade-badge", rgb && "px-upgrade-badge-rgb", className)} title={rgb ? "Максимальная прокачка +3 · RGB" : `Прокачка +${value}`}>
      +{value}
      {rgb && <span className="px-upgrade-badge-rgb-label">RGB</span>}
    </span>
  );
}
