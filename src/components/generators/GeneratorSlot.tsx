"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatPower, getTierColor } from "@/lib/utils";
import type { UserGenerator, Generator } from "@/types/game";
import { GeneratorVisual } from "./GeneratorVisual";
import { Zap, Lock, Plus, ArrowUpCircle } from "lucide-react";

interface GeneratorSlotProps {
  slotIndex: number;
  userGenerator?: UserGenerator;
  isUnlocked: boolean;
  onUpgradeClick?: () => void;
  onSlotClick?: (slotIndex: number) => void;
  isSelected?: boolean;
}

export function GeneratorSlot({
  slotIndex,
  userGenerator,
  isUnlocked,
  onUpgradeClick,
  onSlotClick,
  isSelected,
}: GeneratorSlotProps) {
  const [isHovered, setIsHovered] = useState(false);

  const generator = userGenerator?.generator as Generator | undefined;

  if (!isUnlocked) {
    return (
      <button
        onClick={onUpgradeClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={cn(
          "aspect-square rounded-xl border-2 border-dashed",
          "flex flex-col items-center justify-center gap-2",
          "transition-all duration-300 relative overflow-hidden",
          "group",
          "border-dark-border/30 bg-dark-bg/20 hover:border-yellow-500/50 hover:bg-yellow-500/5"
        )}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-dark-bg/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

        <div className={cn(
          "w-12 h-12 rounded-xl flex items-center justify-center",
          "border border-dashed transition-all duration-300",
          "border-dark-border/30 bg-dark-card/20 group-hover:border-yellow-500/50 group-hover:bg-yellow-500/10"
        )}>
          <Lock className={cn(
            "w-5 h-5 transition-all duration-300",
            "text-dark-muted/50 group-hover:text-yellow-400"
          )} />
        </div>

        <span className={cn(
          "text-xs font-medium transition-colors",
          "text-dark-muted/50 group-hover:text-yellow-400"
        )}>
          Слот #{slotIndex}
        </span>

        <div className={cn(
          "absolute bottom-2 left-1/2 -translate-x-1/2",
          "flex items-center gap-1 text-[10px]",
          "text-dark-muted/30 group-hover:text-yellow-400/60"
        )}>
          <ArrowUpCircle className="w-3 h-3" />
          <span>Разблокировать</span>
        </div>
      </button>
    );
  }

  if (!userGenerator || !generator) {
    return (
      <button
        onClick={() => onSlotClick?.(slotIndex)}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={cn(
          "aspect-square rounded-xl border-2 border-dashed",
          "flex flex-col items-center justify-center gap-2",
          "transition-all duration-300 relative overflow-hidden",
          "group",
          isSelected
            ? "border-yellow-500 bg-yellow-500/10 ring-2 ring-yellow-500/30"
            : "border-dark-border/50 bg-dark-bg/30 hover:border-yellow-500/50 hover:bg-yellow-500/5"
        )}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-dark-bg/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

        <div className={cn(
          "w-12 h-12 rounded-xl flex items-center justify-center",
          "border border-dashed transition-all duration-300",
          isSelected
            ? "border-yellow-500 bg-yellow-500/20"
            : "border-dark-border/50 bg-dark-card/30 group-hover:border-yellow-500/50 group-hover:bg-yellow-500/10"
        )}>
          <Plus className={cn(
            "w-5 h-5 transition-all duration-300",
            isSelected
              ? "text-yellow-400 scale-110"
              : "text-dark-muted group-hover:text-yellow-400 group-hover:scale-110"
          )} />
        </div>

        <span className={cn(
          "text-xs font-medium transition-colors",
          isSelected ? "text-yellow-400" : "text-dark-muted group-hover:text-yellow-400"
        )}>
          {isSelected ? "Выберите генератор" : `Слот #${slotIndex}`}
        </span>

        <div className={cn(
          "absolute bottom-2 left-1/2 -translate-x-1/2",
          "flex items-center gap-1 text-[10px]",
          isSelected ? "text-yellow-400/60" : "text-dark-muted/50"
        )}>
          <Zap className="w-3 h-3" />
          <span>Нет генератора</span>
        </div>
      </button>
    );
  }

  const tierColors = {
    1: "from-slate-500/20 to-slate-600/10 border-slate-500/30",
    2: "from-blue-500/20 to-blue-600/10 border-blue-500/30",
    3: "from-purple-500/20 to-purple-600/10 border-purple-500/30",
    4: "from-orange-500/20 to-orange-600/10 border-orange-500/30",
    5: "from-red-500/20 to-red-600/10 border-red-500/30",
    6: "from-pink-500/20 to-pink-600/10 border-pink-500/30",
    7: "from-teal-500/20 to-teal-600/10 border-teal-500/30",
    8: "from-amber-500/20 to-amber-600/10 border-amber-500/30",
    9: "from-cyan-500/20 to-cyan-600/10 border-cyan-500/30",
    10: "from-yellow-500/20 to-yellow-600/10 border-yellow-500/40",
  };

  const tierColor = tierColors[generator.tier as keyof typeof tierColors] || tierColors[1];

  return (
    <button
      onClick={() => onSlotClick?.(slotIndex)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "aspect-square rounded-xl border overflow-hidden",
        "flex flex-col relative group",
        "bg-gradient-to-br",
        tierColor,
        "transition-all duration-300",
        isHovered && "scale-[1.02] shadow-lg",
        isSelected && "ring-2 ring-yellow-500/50"
      )}
    >
      <div
        className={cn(
          "absolute inset-0 rounded-xl pointer-events-none transition-opacity duration-300",
          isHovered ? "opacity-100" : "opacity-50"
        )}
        style={{
          background: `radial-gradient(circle at 50% 20%, ${
            generator.tier <= 3 ? 'rgba(251, 191, 36, 0.2)' :
            generator.tier <= 6 ? 'rgba(59, 130, 246, 0.2)' :
            generator.tier <= 8 ? 'rgba(168, 85, 247, 0.25)' :
            'rgba(234, 179, 8, 0.3)'
          } 0%, transparent 50%)`
        }}
      />

      <div className="absolute top-2 left-2 flex items-center gap-1.5 z-10">
        <div className="w-2 h-2 rounded-full bg-yellow-500 animate-pulse shadow-lg shadow-yellow-500/50" />
        <span className={cn("text-[10px] font-bold tracking-wide px-1.5 py-0.5 rounded bg-dark-bg/60 backdrop-blur-sm", getTierColor(generator.tier))}>
          T{generator.tier}
        </span>
      </div>

      <div className="absolute top-2 right-2 z-10">
        <div className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-dark-bg/60 backdrop-blur-sm text-yellow-400">
          #{slotIndex}
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center pt-6 px-2">
        <div className={cn("relative transition-transform duration-300", isHovered && "scale-105")}>
          <GeneratorVisual
            generatorId={generator.id}
            tier={generator.tier}
            iconKey={generator.icon_key}
            imageUrl={generator.image_url}
            isActive={true}
            size="md"
          />
        </div>
      </div>

      <div className="relative p-2.5 bg-dark-bg/60 backdrop-blur-sm border-t border-white/5">
        <div className="text-xs font-semibold truncate text-center mb-2">
          {generator.name}
        </div>

        <div className="flex items-center justify-center">
          <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-yellow-500/10 text-yellow-400 font-medium text-[10px]">
            <Zap className="w-3 h-3" />
            <span>{formatPower(generator.power_output_watts)}</span>
          </div>
        </div>
      </div>
    </button>
  );
}
