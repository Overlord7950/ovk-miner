"use client";

import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import type { UserMiner, Miner } from "@/types/game";
import { removeMiner } from "@/actions/miners";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { X, Loader2, Lock } from "lucide-react";
import { MinerVisual, getRarityClass, type RarityClass } from "@/components/miners/MinerVisual";

interface MinerSlot2DProps {
  slotIndex: number;
  userMiner?: UserMiner;
  onPlaceClick?: (slotIndex: number) => void;
  isSelected?: boolean;
  isLocked?: boolean;
  isPowerDeficit?: boolean;
}

const RARITY_COLORS: Record<RarityClass, { bg: string; border: string; glow: string }> = {
  common: { bg: "#4b5563", border: "#6b7280", glow: "rgba(107,114,128,0.3)" },
  uncommon: { bg: "#166534", border: "#22c55e", glow: "rgba(34,197,94,0.4)" },
  rare: { bg: "#1e40af", border: "#3b82f6", glow: "rgba(59,130,246,0.4)" },
  super_rare: { bg: "#6b21a8", border: "#8b5cf6", glow: "rgba(139,92,246,0.5)" },
  epic: { bg: "#a21caf", border: "#d946ef", glow: "rgba(217,70,239,0.5)" },
  legendary: { bg: "#b45309", border: "#f59e0b", glow: "rgba(245,158,11,0.5)" },
  mythic: { bg: "#b91c1c", border: "#ef4444", glow: "rgba(239,68,68,0.5)" },
  cosmic: { bg: "#0e7490", border: "#06b6d4", glow: "rgba(6,182,212,0.5)" },
  divine: { bg: "#a16207", border: "#fde68a", glow: "rgba(253,230,138,0.6)" },
  immortal: { bg: "#be185d", border: "#ec4899", glow: "rgba(236,72,153,0.5)" },
  supreme: { bg: "#0369a1", border: "#0ea5e9", glow: "rgba(14,165,233,0.6)" },
  galactic: { bg: "#7e22ce", border: "#a855f7", glow: "rgba(168,85,247,0.7)" },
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
      void err;
    } finally {
      setIsRemoving(false);
    }
  };

  if (isLocked) {
    return (
      <div className="pxs pxs-locked">
        <Lock className="w-3 h-3 text-gray-600" />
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
  const animate = settings.animations;

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "pxs pxs-with-visual",
        isHovered && "pxs-active",
        isPowerDeficit && "pxs-deficit"
      )}
      style={{
        "--pxs-bg": rarityStyle.bg,
        "--pxs-border": rarityStyle.border,
        "--pxs-glow": rarityStyle.glow,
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

      <div className="pxs-visual-wrap">
        <MinerVisual
          minerId={miner.id}
          tier={miner.tier}
          isActive={animate && !isPowerDeficit}
          isPowerDeficit={isPowerDeficit}
          size="sm"
        />
      </div>

      <div className="pxs-rarity-badge" data-rarity={rarity}>
        {rarity.charAt(0).toUpperCase()}
      </div>
    </div>
  );
}
