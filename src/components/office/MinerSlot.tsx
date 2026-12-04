"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatOVKRate, formatPower, getTierColor } from "@/lib/utils";
import type { UserMiner, Miner } from "@/types/game";
import { removeMiner } from "@/actions/miners";
import { useGame } from "@/context/GameContext";
import { MinerVisual } from "@/components/miners/MinerVisual";
import { Zap, TrendingUp, X, Loader2, Plus, Power } from "lucide-react";

interface MinerSlotProps {
  slotIndex: number;
  userMiner?: UserMiner;
  onPlaceClick?: (slotIndex: number) => void;
  isSelected?: boolean;
}

export function MinerSlot({ slotIndex, userMiner, onPlaceClick, isSelected }: MinerSlotProps) {
  const [isRemoving, setIsRemoving] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const { updateUserMiner, refreshProfile } = useGame();

  const miner = userMiner?.miner as Miner | undefined;
  const isEmpty = !userMiner || !miner;

  const handleRemove = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!userMiner || isRemoving) return;

    setIsRemoving(true);
    try {
      const result = await removeMiner(userMiner.id);
      if (result.success) {
        updateUserMiner(userMiner.id, { slot_index: null });
        await refreshProfile();
      }
    } catch (err) {
      console.error("Error removing miner:", err);
    } finally {
      setIsRemoving(false);
    }
  };

  if (isEmpty) {
    return (
      <button
        onClick={() => onPlaceClick?.(slotIndex)}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={cn(
          "aspect-square rounded-xl border-2 border-dashed",
          "flex flex-col items-center justify-center gap-2 pt-4",
          "transition-all duration-300 relative overflow-hidden",
          "group",
          isSelected
            ? "border-ovk-500 bg-ovk-500/10 ring-2 ring-ovk-500/30"
            : "border-dark-border/50 bg-dark-bg/30 hover:border-ovk-500/50 hover:bg-ovk-500/5"
        )}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-dark-bg/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

        <div className={cn(
          "w-14 h-14 rounded-xl flex items-center justify-center",
          "border border-dashed transition-all duration-300",
          isSelected
            ? "border-ovk-500 bg-ovk-500/20"
            : "border-dark-border/50 bg-dark-card/30 group-hover:border-ovk-500/50 group-hover:bg-ovk-500/10"
        )}>
          <Plus className={cn(
            "w-6 h-6 transition-all duration-300",
            isSelected
              ? "text-ovk-400 scale-110"
              : "text-dark-muted group-hover:text-ovk-400 group-hover:scale-110"
          )} />
        </div>

        <span className={cn(
          "text-xs font-medium transition-colors",
          isSelected ? "text-ovk-400" : "text-dark-muted group-hover:text-ovk-400"
        )}>
          {isSelected ? "Выберите майнер" : "Пустой слот"}
        </span>

        <div className={cn(
          "absolute bottom-2 left-1/2 -translate-x-1/2",
          "flex items-center gap-1 text-[10px]",
          isSelected ? "text-ovk-400/60" : "text-dark-muted/50"
        )}>
          <Power className="w-3 h-3" />
          <span>Нет питания</span>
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

  const tierColor = tierColors[miner.tier as keyof typeof tierColors] || tierColors[1];

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "aspect-square rounded-xl border overflow-hidden",
        "flex flex-col relative group",
        "bg-gradient-to-br",
        tierColor,
        "transition-all duration-300",
        isHovered && "scale-[1.02] shadow-lg"
      )}
    >
      <div
        className={cn(
          "absolute inset-0 rounded-xl pointer-events-none transition-opacity duration-300",
          isHovered ? "opacity-100" : "opacity-50"
        )}
        style={{
          background: `radial-gradient(circle at 50% 20%, ${
            miner.tier <= 3 ? 'rgba(34, 197, 94, 0.2)' :
            miner.tier <= 6 ? 'rgba(59, 130, 246, 0.2)' :
            miner.tier <= 8 ? 'rgba(168, 85, 247, 0.25)' :
            'rgba(234, 179, 8, 0.3)'
          } 0%, transparent 50%)`
        }}
      />

      <div className="absolute top-2 left-2 flex items-center gap-1.5 z-10">
        <div className="w-2 h-2 rounded-full bg-ovk-500 animate-pulse shadow-lg shadow-ovk-500/50" />
        <span className={cn("text-[10px] font-bold tracking-wide px-1.5 py-0.5 rounded bg-dark-bg/60 backdrop-blur-sm", getTierColor(miner.tier))}>
          T{miner.tier}
        </span>
      </div>

      <button
        onClick={handleRemove}
        disabled={isRemoving}
        className={cn(
          "absolute top-2 right-2 p-1.5 rounded-lg z-10",
          "bg-dark-bg/60 backdrop-blur-sm",
          "text-dark-muted hover:text-white hover:bg-red-500/90",
          "transition-all duration-200",
          "opacity-0 group-hover:opacity-100"
        )}
        title="Убрать в инвентарь"
      >
        {isRemoving ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <X className="w-3.5 h-3.5" />
        )}
      </button>

      <div className="flex-1 flex items-center justify-center pt-6 px-2">
        <div className={cn("relative transition-transform duration-300", isHovered && "scale-105")}>
          <MinerVisual
            minerId={miner.id}
            tier={miner.tier}
            isActive={true}
            size="md"
          />
        </div>
      </div>

      <div className="relative p-2.5 bg-dark-bg/60 backdrop-blur-sm border-t border-white/5">
        <div className="text-xs font-semibold truncate text-center mb-2">
          {miner.name}
        </div>

        <div className="flex items-center justify-between text-[10px]">
          <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-ovk-500/10 text-ovk-400 font-medium">
            <TrendingUp className="w-3 h-3" />
            <span className="font-mono">{formatOVKRate(miner.ovk_per_minute)}</span>
          </div>
          <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-yellow-500/10 text-yellow-400 font-medium">
            <Zap className="w-3 h-3" />
            <span>{formatPower(miner.power_watts)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
