"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import { Lock } from "lucide-react";
import type { Generator } from "@/types/game";
import { UpgradeBadge } from "@/components/miners/UpgradeBadge";
import { PixelSprite } from "@/components/room/PixelSprite";
import { getGeneratorSpriteFrame } from "@/lib/pixel/device-sprites";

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

  return (
    <div
      className={cn("fgen fgen-active fgen-pixel", animate && "fgen-animate", onSelect && "fgen-selectable", isFocused && "fgen-focused")}
      title={generator.name}
      {...selectableProps(generator.name, onSelect)}
    >
      <PixelSprite
        frame={getGeneratorSpriteFrame(generator.tier, animate ? animFrame : 0, true)}
        scale={1}
        className="fgen-pixel-sprite"
      />
      <UpgradeBadge level={upgradeLevel} className="fgen-upgrade-badge" />
    </div>
  );
}
