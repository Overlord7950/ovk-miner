"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatOVKRate, formatPower, getTierColor } from "@/lib/utils";
import type { UserMiner, Miner } from "@/types/game";
import { removeMiner } from "@/actions/miners";
import { useGame } from "@/context/GameContext";
import { X, Loader2, Lock } from "lucide-react";

interface MinerSlot2DProps {
  slotIndex: number;
  userMiner?: UserMiner;
  onPlaceClick?: (slotIndex: number) => void;
  isSelected?: boolean;
  isLocked?: boolean;
}

const TIER_COLORS: Record<number, { frame: string; glow: string; led: string }> = {
  1: { frame: "#6b7280", glow: "rgba(107,114,128,0.4)", led: "#9ca3af" },
  2: { frame: "#3b82f6", glow: "rgba(59,130,246,0.4)", led: "#60a5fa" },
  3: { frame: "#8b5cf6", glow: "rgba(139,92,246,0.4)", led: "#a78bfa" },
  4: { frame: "#f97316", glow: "rgba(249,115,22,0.4)", led: "#fb923c" },
  5: { frame: "#ef4444", glow: "rgba(239,68,68,0.4)", led: "#f87171" },
  6: { frame: "#ec4899", glow: "rgba(236,72,153,0.4)", led: "#f472b6" },
  7: { frame: "#14b8a6", glow: "rgba(20,184,166,0.4)", led: "#2dd4bf" },
  8: { frame: "#f59e0b", glow: "rgba(245,158,11,0.5)", led: "#fbbf24" },
  9: { frame: "#06b6d4", glow: "rgba(6,182,212,0.5)", led: "#22d3ee" },
  10: { frame: "#eab308", glow: "rgba(234,179,8,0.6)", led: "#facc15" },
};

export function MinerSlot2D({ slotIndex, userMiner, onPlaceClick, isSelected, isLocked }: MinerSlot2DProps) {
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

  if (isLocked) {
    return (
      <div className="pxl-mslot pxl-mslot-locked">
        <div className="pxl-mslot-lock-icon">
          <Lock className="w-3 h-3 md:w-4 md:h-4" />
        </div>
        <div className="pxl-mslot-lock-bars">
          <div className="pxl-mslot-bar" />
          <div className="pxl-mslot-bar" />
          <div className="pxl-mslot-bar" />
        </div>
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
          "pxl-mslot pxl-mslot-empty",
          isSelected && "pxl-mslot-selected",
          isHovered && "pxl-mslot-hover"
        )}
      >
        <div className="pxl-mslot-empty-inner">
          <div className="pxl-mslot-plus">+</div>
          <div className="pxl-mslot-num">#{slotIndex + 1}</div>
        </div>
        <div className="pxl-mslot-platform" />
      </button>
    );
  }

  const tierStyle = TIER_COLORS[miner.tier] || TIER_COLORS[1];

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "pxl-mslot pxl-mslot-filled",
        isHovered && "pxl-mslot-active"
      )}
      style={{
        "--tier-frame": tierStyle.frame,
        "--tier-glow": tierStyle.glow,
        "--tier-led": tierStyle.led,
      } as React.CSSProperties}
    >
      <button
        onClick={handleRemove}
        disabled={isRemoving}
        className="pxl-mslot-remove"
      >
        {isRemoving ? (
          <Loader2 className="w-2.5 h-2.5 animate-spin" />
        ) : (
          <X className="w-2.5 h-2.5" />
        )}
      </button>

      <div className="pxl-mslot-tier">T{miner.tier}</div>

      <div className="pxl-mslot-case">
        <div className="pxl-mslot-case-top" />
        <div className="pxl-mslot-case-body">
          <div className="pxl-mslot-vents">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="pxl-mslot-vent" />
            ))}
          </div>
          <div className="pxl-mslot-fan">
            <div className={cn("pxl-mslot-fan-blade", "pxl-fan-spin")} />
          </div>
          <div className="pxl-mslot-leds">
            <div className="pxl-mslot-led pxl-led-blink" />
            <div className="pxl-mslot-led pxl-led-blink-delay" />
          </div>
        </div>
        <div className="pxl-mslot-case-bottom">
          <div className="pxl-mslot-port" />
          <div className="pxl-mslot-port" />
        </div>
      </div>

      <div className="pxl-mslot-info">
        <div className="pxl-mslot-rate">{formatOVKRate(miner.ovk_per_minute)}</div>
        <div className="pxl-mslot-power">{formatPower(miner.power_watts)}</div>
      </div>

      <div className="pxl-mslot-platform" />
      <div className="pxl-mslot-shadow" />
    </div>
  );
}
