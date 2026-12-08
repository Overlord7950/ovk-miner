"use client";

import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import type { UserMiner, Miner } from "@/types/game";
import { removeMiner } from "@/actions/miners";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { useSfx } from "@/hooks/useSfx";
import { X, Loader2, Lock } from "lucide-react";
import { MinerVisual, resolveRarity, type RarityClass } from "@/components/miners/MinerVisual";
import { isRgbLevel } from "@/lib/game/upgrades";
import { formatOVKRate } from "@/lib/utils";
import { getMinerTemperature } from "@/lib/game/systems";

export const MINER_DRAG_TYPE = "application/x-ovk-miner";

interface MinerSlot2DProps {
  slotIndex: number;
  userMiner?: UserMiner;
  onPlaceClick?: (slotIndex: number) => void;
  onMinerClick?: (userMiner: UserMiner) => void;
  onRemove?: (userMiner: UserMiner) => void;
  onDropMiner?: (userMinerId: string, slotIndex: number) => void;
  onDragStartMiner?: (userMinerId: string) => void;
  onDragEndMiner?: () => void;
  isSelected?: boolean;
  isLocked?: boolean;
  isPowerDeficit?: boolean;
  isTarget?: boolean;
  isMoving?: boolean;
  isFocused?: boolean;
  isPending?: boolean;
  landedKey?: number;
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

export function MinerSlot2D({
  slotIndex,
  userMiner,
  onPlaceClick,
  onMinerClick,
  onRemove,
  onDropMiner,
  onDragStartMiner,
  onDragEndMiner,
  isSelected,
  isLocked,
  isPowerDeficit,
  isTarget,
  isMoving,
  isFocused,
  isPending,
  landedKey,
}: MinerSlot2DProps) {
  const [isRemoving, setIsRemoving] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const { updateUserMiner, refreshProfile, minerBuffers, systems } = useGame();
  const { settings } = useSettings();
  const sfx = useSfx();

  const miner = userMiner?.miner as Miner | undefined;
  const isEmpty = !userMiner || !miner;

  const rarity = useMemo(() => miner ? resolveRarity(miner.id, miner.rarity) : "common", [miner]);

  const handleRemove = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!userMiner || isRemoving) return;

    if (onRemove) {
      onRemove(userMiner);
      return;
    }

    setIsRemoving(true);
    try {
      const result = await removeMiner(userMiner.id);
      if (result.success) {
        sfx("drop");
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
      <div className="pxs pxs-locked" title="Слот закрыт — расширьте офис">
        <Lock className="w-3 h-3 text-gray-600" />
      </div>
    );
  }

  if (isEmpty) {
    const canDrop = Boolean(onDropMiner);
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onPlaceClick?.(slotIndex);
        }}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onDragOver={(e) => {
          if (!canDrop || !e.dataTransfer.types.includes(MINER_DRAG_TYPE)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "move";
          if (!isDragOver) setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          setIsDragOver(false);
          const id = e.dataTransfer.getData(MINER_DRAG_TYPE);
          if (!id || !onDropMiner) return;
          e.preventDefault();
          onDropMiner(id, slotIndex);
        }}
        aria-label={`Пустой слот ${slotIndex + 1}`}
        className={cn(
          "pxs pxs-empty",
          isSelected && "pxs-selected",
          isHovered && "pxs-hover",
          isTarget && "pxs-target",
          isDragOver && "pxs-drop-hover"
        )}
      >
        <span className="pxs-plus">+</span>
      </button>
    );
  }

  const minerBuffer = minerBuffers[userMiner.id];
  const level = Math.max(0, Number(userMiner.upgrade_level ?? 0));
  const temp = getMinerTemperature(systems.temp, miner.tier, !isPowerDeficit, 1);
  const slotTitle = [
    `#${miner.id} ${miner.name}${level > 0 ? ` +${level}${level >= 3 ? " RGB" : ""}` : ""}`,
    isPowerDeficit ? "отключён: не хватает мощности (−50%)" : "работает",
    minerBuffer ? `буфер ${formatOVKRate(minerBuffer.amount)}/${formatOVKRate(minerBuffer.cap)} OVK (${Math.round(minerBuffer.fill * 100)}%)` : null,
    `${temp.toFixed(0)}°C`,
  ]
    .filter(Boolean)
    .join(" · ");
  const rarityStyle = RARITY_COLORS[rarity];
  const animate = settings.animations;
  const draggable = Boolean(onDragStartMiner) && !isPending;

  return (
    <div
      key={landedKey}
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        onMinerClick?.(userMiner);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onMinerClick?.(userMiner);
        }
      }}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData(MINER_DRAG_TYPE, userMiner.id);
        e.dataTransfer.effectAllowed = "move";
        onDragStartMiner?.(userMiner.id);
      }}
      onDragEnd={() => onDragEndMiner?.()}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "pxs pxs-clean-miner",
        isHovered && "pxs-active",
        isPowerDeficit && "pxs-deficit",
        isMoving && "pxs-moving",
        isFocused && "pxs-focused",
        isPending && "pxs-pending",
        landedKey !== undefined && animate && "pxs-landed",
        isRgbLevel(userMiner.upgrade_level) && "pxs-rgb",
        isRgbLevel(userMiner.upgrade_level) && animate && "pxs-rgb-anim",
        minerBuffer?.isFull && "pxs-buffer-full",
        minerBuffer?.isFull && animate && "pxs-buffer-full-anim"
      )}
      data-status={isPowerDeficit ? "no_power" : "working"}
      title={slotTitle}
      aria-label={slotTitle}
      style={{
        "--pxs-bg": rarityStyle.bg,
        "--pxs-border": rarityStyle.border,
        "--pxs-glow": rarityStyle.glow,
      } as React.CSSProperties}
    >
      <button
        type="button"
        onClick={handleRemove}
        disabled={isRemoving || isPending}
        className="pxs-remove"
        aria-label="Убрать в инвентарь"
      >
        {isRemoving || isPending ? (
          <Loader2 className="w-2 h-2 animate-spin" />
        ) : (
          <X className="w-2 h-2" />
        )}
      </button>


      <MinerVisual
        minerId={miner.id}
        tier={miner.tier}
        imageUrl={miner.image_url}
        rarity={miner.rarity}
        upgradeLevel={userMiner.upgrade_level}
        isActive={animate && !isPowerDeficit}
        isPowerDeficit={isPowerDeficit}
        size="sm"
      />
      {minerBuffer && (
        <span className={cn("pxs-fillbar", minerBuffer.isFull && "pxs-fillbar-full")} aria-hidden>
          <i style={{ width: `${Math.round(minerBuffer.fill * 100)}%` }} />
        </span>
      )}
    </div>
  );
}
