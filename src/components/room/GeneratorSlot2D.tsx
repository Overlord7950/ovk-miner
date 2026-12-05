"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatPower, getTierColor } from "@/lib/utils";
import type { UserGenerator, Generator } from "@/types/game";
import { GeneratorVisual } from "@/components/generators/GeneratorVisual";
import { Lock, Plus, Zap } from "lucide-react";

interface GeneratorSlot2DProps {
  slotIndex: number;
  userGenerator?: { generator?: Generator } & UserGenerator;
  isUnlocked: boolean;
  isSelected?: boolean;
  onSlotClick?: (slotIndex: number) => void;
}

export function GeneratorSlot2D({
  slotIndex,
  userGenerator,
  isUnlocked,
  isSelected,
  onSlotClick,
}: GeneratorSlot2DProps) {
  const [isHovered, setIsHovered] = useState(false);

  const generator = userGenerator?.generator;

  if (!isUnlocked) {
    return (
      <div
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="gen-slot-2d-locked group"
      >
        <Lock className={cn(
          "w-4 h-4 md:w-5 md:h-5 transition-all",
          "text-gray-600 group-hover:text-yellow-500/50"
        )} />
        <div className="text-[8px] md:text-[10px] text-gray-600 mt-1">
          #{slotIndex}
        </div>
      </div>
    );
  }

  if (!userGenerator || !generator) {
    return (
      <button
        onClick={() => onSlotClick?.(slotIndex)}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={cn(
          "gen-slot-2d-empty group",
          isSelected && "gen-slot-2d-selected"
        )}
      >
        <div className="gen-slot-2d-number">#{slotIndex}</div>
        <Plus className={cn(
          "w-5 h-5 md:w-6 md:h-6 transition-all",
          isSelected ? "text-yellow-400 scale-110" : "text-gray-500 group-hover:text-yellow-400 group-hover:scale-110"
        )} />
        {isSelected && (
          <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-[8px] text-yellow-400 whitespace-nowrap">
            Выберите
          </div>
        )}
      </button>
    );
  }

  const tierGlow = {
    1: "shadow-slate-500/40",
    2: "shadow-blue-500/40",
    3: "shadow-purple-500/40",
    4: "shadow-orange-500/40",
    5: "shadow-red-500/40",
    6: "shadow-pink-500/40",
    7: "shadow-teal-500/40",
    8: "shadow-amber-500/40",
    9: "shadow-cyan-500/40",
    10: "shadow-yellow-500/60",
  };

  return (
    <button
      onClick={() => onSlotClick?.(slotIndex)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "gen-slot-2d-filled group",
        tierGlow[generator.tier as keyof typeof tierGlow] || tierGlow[1],
        isHovered && "gen-slot-2d-hover",
        isSelected && "ring-2 ring-yellow-400/50"
      )}
    >
      <div className="gen-slot-2d-number">#{slotIndex}</div>

      <div className={cn(
        "gen-slot-2d-tier",
        getTierColor(generator.tier)
      )}>
        T{generator.tier}
      </div>

      <div className="gen-slot-2d-active-led animate-pulse" />

      <div className={cn(
        "gen-slot-2d-visual",
        isHovered && "scale-105"
      )}>
        <GeneratorVisual
          generatorId={generator.id}
          tier={generator.tier}
          iconKey={generator.icon_key}
          isActive={true}
          size="sm"
        />
      </div>

      <div className="gen-slot-2d-output">
        <Zap className="w-3 h-3 text-yellow-400" />
        <span>{formatPower(generator.power_output_watts)}</span>
      </div>

      <div className="gen-slot-2d-name">{generator.name}</div>
    </button>
  );
}
