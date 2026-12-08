"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Lock } from "lucide-react";
import type { Generator } from "@/types/game";
import { UpgradeBadge } from "@/components/miners/UpgradeBadge";
import { PixelSprite } from "@/components/room/PixelSprite";
import { getGeneratorSpriteFrame } from "@/lib/pixel/device-sprites";
import { SpriteImage } from "@/components/ui/SpriteImage";
import { resolveSpriteUrl } from "@/lib/pixel/sprite-sheet";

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
  onUnlock?: () => void;
  unlockLabel?: string;
}

export function FloorGenerator({ slotIndex, generator, isUnlocked, animFrame, animate, upgradeLevel, isFocused, onSelect, onUnlock, unlockLabel }: FloorGeneratorProps) {
  const spriteUrl = resolveSpriteUrl(generator?.image_url);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  if (!isUnlocked) {
    if (onUnlock) {
      return (
        <button
          type="button"
          className="fgen fgen-locked fgen-unlockable"
          onClick={(e) => {
            e.stopPropagation();
            onUnlock();
          }}
          title={`Слот генератора #${slotIndex}: открыть${unlockLabel ? ` за ${unlockLabel} OVK` : ""}`}
        >
          <div className="fgen-frame">
            <Lock className="w-4 h-4 text-px-yellow" />
            {unlockLabel && <span className="fgen-unlock-cost">{unlockLabel}</span>}
          </div>
        </button>
      );
    }
    return (
      <div className="fgen fgen-locked" title={`Слот генератора #${slotIndex} закрыт — сначала откройте предыдущий`}>
        <div className="fgen-frame">
          <Lock className="w-4 h-4 text-gray-600" />
        </div>
      </div>
    );
  }

  if (!generator) {
    return (
      <Link href="/shop" className="fgen fgen-empty" title={`Слот генератора #${slotIndex} свободен — купить генератор`}>
        <div className="fgen-frame">
          <span className="fgen-plus">+</span>
        </div>
      </Link>
    );
  }

  if (spriteUrl && brokenUrl !== spriteUrl) {
    return (
      <div
        className={cn("fgen fgen-active fgen-sprite", animate && "fgen-animate", onSelect && "fgen-selectable", isFocused && "fgen-focused")}
        title={generator.name}
        {...selectableProps(generator.name, onSelect)}
      >
        <SpriteImage src={spriteUrl} alt={generator.name} animate={animate} expectedAspect={0.8} onError={() => setBrokenUrl(spriteUrl)} />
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
