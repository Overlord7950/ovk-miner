"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatOVKRate, formatPower, getTierColor } from "@/lib/utils";
import type { UserMiner, Miner } from "@/types/game";
import { removeMiner } from "@/actions/miners";
import { useGame } from "@/context/GameContext";
import { MinerVisual } from "@/components/miners/MinerVisual";
import { X, Loader2, Plus } from "lucide-react";

interface MinerSlot2DProps {
  slotIndex: number;
  userMiner?: UserMiner;
  onPlaceClick?: (slotIndex: number) => void;
  isSelected?: boolean;
}

export function MinerSlot2D({ slotIndex, userMiner, onPlaceClick, isSelected }: MinerSlot2DProps) {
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
          "slot-2d-empty group",
          isSelected && "slot-2d-selected"
        )}
      >
        <div className="slot-2d-number">#{slotIndex + 1}</div>
        <Plus className={cn(
          "w-4 h-4 md:w-5 md:h-5 transition-all",
          isSelected ? "text-ovk-400 scale-110" : "text-gray-500 group-hover:text-ovk-400 group-hover:scale-110"
        )} />
        {isSelected && (
          <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 text-[8px] text-ovk-400 whitespace-nowrap">
            Выберите
          </div>
        )}
      </button>
    );
  }

  const tierGlow = {
    1: "shadow-slate-500/30",
    2: "shadow-blue-500/30",
    3: "shadow-purple-500/30",
    4: "shadow-orange-500/30",
    5: "shadow-red-500/30",
    6: "shadow-pink-500/30",
    7: "shadow-teal-500/30",
    8: "shadow-amber-500/30",
    9: "shadow-cyan-500/30",
    10: "shadow-yellow-500/50",
  };

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "slot-2d-filled group",
        tierGlow[miner.tier as keyof typeof tierGlow] || tierGlow[1],
        isHovered && "slot-2d-hover"
      )}
    >
      <div className="slot-2d-number">#{slotIndex + 1}</div>

      <div className={cn(
        "slot-2d-tier",
        getTierColor(miner.tier)
      )}>
        T{miner.tier}
      </div>

      <button
        onClick={handleRemove}
        disabled={isRemoving}
        className="slot-2d-remove opacity-0 group-hover:opacity-100"
        title="Убрать"
      >
        {isRemoving ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <X className="w-3 h-3" />
        )}
      </button>

      <div className="slot-2d-led animate-pulse" />

      <div className={cn(
        "slot-2d-miner-visual",
        isHovered && "scale-105"
      )}>
        <MinerVisual
          minerId={miner.id}
          tier={miner.tier}
          isActive={true}
          size="sm"
        />
      </div>

      <div className="slot-2d-stats">
        <div className="slot-2d-stat-rate">
          {formatOVKRate(miner.ovk_per_minute)}
        </div>
        <div className="slot-2d-stat-power">
          {formatPower(miner.power_watts)}
        </div>
      </div>

      <div className="slot-2d-name">{miner.name}</div>
    </div>
  );
}
