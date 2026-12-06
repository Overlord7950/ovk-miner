"use client";

import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import type { UserMiner, Miner } from "@/types/game";
import { removeMiner } from "@/actions/miners";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { X, Loader2, Lock } from "lucide-react";
import { getRarityClass, type RarityClass } from "@/components/miners/MinerVisual";

interface MinerSlot2DProps {
  slotIndex: number;
  userMiner?: UserMiner;
  onPlaceClick?: (slotIndex: number) => void;
  isSelected?: boolean;
  isLocked?: boolean;
  isPowerDeficit?: boolean;
}

const RARITY_COLORS: Record<RarityClass, { bg: string; border: string; led: string }> = {
  common: { bg: "#6b7280", border: "#9ca3af", led: "#22c55e" },
  uncommon: { bg: "#22c55e", border: "#4ade80", led: "#86efac" },
  rare: { bg: "#3b82f6", border: "#60a5fa", led: "#93c5fd" },
  super_rare: { bg: "#8b5cf6", border: "#a78bfa", led: "#c4b5fd" },
  epic: { bg: "#d946ef", border: "#e879f9", led: "#f0abfc" },
  legendary: { bg: "#f59e0b", border: "#fbbf24", led: "#fcd34d" },
  mythic: { bg: "#ef4444", border: "#f87171", led: "#fca5a5" },
  cosmic: { bg: "#06b6d4", border: "#22d3ee", led: "#67e8f9" },
  divine: { bg: "#fef3c7", border: "#fde68a", led: "#fef9c3" },
  immortal: { bg: "#ec4899", border: "#f472b6", led: "#f9a8d4" },
  supreme: { bg: "#0ea5e9", border: "#38bdf8", led: "#7dd3fc" },
  galactic: { bg: "#a855f7", border: "#c084fc", led: "#e9d5ff" },
};

export function MinerSlot2D({ slotIndex, userMiner, onPlaceClick, isSelected, isLocked, isPowerDeficit }: MinerSlot2DProps) {
  const [isRemoving, setIsRemoving] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const { updateUserMiner, refreshProfile } = useGame();
  const { settings } = useSettings();

  const miner = userMiner?.miner as Miner | undefined;
  const isEmpty = !userMiner || !miner;

  const rarity = useMemo(() => miner ? getRarityClass(miner.id) : "common", [miner]);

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

  const rarityStyle = RARITY_COLORS[rarity];
  const animate = settings.animations && !isPowerDeficit;
  const deficitLed = isPowerDeficit ? "#ef4444" : rarityStyle.led;

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn("pxs pxs-filled", isHovered && "pxs-active", isPowerDeficit && "pxs-deficit")}
      style={{
        "--pxs-bg": rarityStyle.bg,
        "--pxs-border": rarityStyle.border,
        "--pxs-led": deficitLed,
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

      <div className="pxs-rarity">{rarity.charAt(0).toUpperCase()}</div>
    </div>
  );
}
