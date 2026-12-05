"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { UserMiner, Miner } from "@/types/game";
import { removeMiner } from "@/actions/miners";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { X, Loader2, Lock } from "lucide-react";

interface MinerSlot2DProps {
  slotIndex: number;
  userMiner?: UserMiner;
  onPlaceClick?: (slotIndex: number) => void;
  isSelected?: boolean;
  isLocked?: boolean;
}

const TIER_COLORS: Record<number, { bg: string; border: string; led: string }> = {
  1: { bg: "#4b5563", border: "#6b7280", led: "#22c55e" },
  2: { bg: "#2563eb", border: "#3b82f6", led: "#60a5fa" },
  3: { bg: "#7c3aed", border: "#8b5cf6", led: "#a78bfa" },
  4: { bg: "#d97706", border: "#f59e0b", led: "#fbbf24" },
  5: { bg: "#dc2626", border: "#ef4444", led: "#f87171" },
  6: { bg: "#db2777", border: "#ec4899", led: "#f472b6" },
  7: { bg: "#0d9488", border: "#14b8a6", led: "#2dd4bf" },
  8: { bg: "#ea580c", border: "#f97316", led: "#fb923c" },
  9: { bg: "#0891b2", border: "#06b6d4", led: "#22d3ee" },
  10: { bg: "#ca8a04", border: "#eab308", led: "#facc15" },
};

export function MinerSlot2D({ slotIndex, userMiner, onPlaceClick, isSelected, isLocked }: MinerSlot2DProps) {
  const [isRemoving, setIsRemoving] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const { updateUserMiner, refreshProfile } = useGame();
  const { settings } = useSettings();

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

  if (isLocked) {
    return (
      <div className="pxs pxs-locked">
        <Lock className="w-2 h-2 md:w-2.5 md:h-2.5 text-gray-600" />
      </div>
    );
  }

  if (isEmpty) {
    return (
      <button
        onClick={() => onPlaceClick?.(slotIndex)}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={cn(
          "pxs pxs-empty",
          isSelected && "pxs-selected",
          isHovered && "pxs-hover"
        )}
      >
        <span className="pxs-plus">+</span>
      </button>
    );
  }

  const tierStyle = TIER_COLORS[miner.tier] || TIER_COLORS[1];
  const animate = settings.animations;

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn("pxs pxs-filled", isHovered && "pxs-active")}
      style={{
        "--pxs-bg": tierStyle.bg,
        "--pxs-border": tierStyle.border,
        "--pxs-led": tierStyle.led,
      } as React.CSSProperties}
    >
      <button
        onClick={handleRemove}
        disabled={isRemoving}
        className="pxs-remove"
      >
        {isRemoving ? (
          <Loader2 className="w-2 h-2 animate-spin" />
        ) : (
          <X className="w-2 h-2" />
        )}
      </button>

      <div className="pxs-case">
        <div className="pxs-vent" />
        <div className="pxs-vent" />
        <div className={cn("pxs-fan", animate && "pxs-fan-spin")} />
      </div>

      <div className={cn("pxs-led", animate && "pxs-led-blink")} />

      <div className="pxs-tier">T{miner.tier}</div>
    </div>
  );
}
