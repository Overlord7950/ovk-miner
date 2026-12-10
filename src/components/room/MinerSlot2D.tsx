"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { UserMiner, Miner } from "@/types/game";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { useSfx } from "@/hooks/useSfx";
import { Lock } from "lucide-react";
import { MinerVisual } from "@/components/miners/MinerVisual";
import { formatOVKRate } from "@/lib/utils";
import { getMinerTemperature } from "@/lib/game/systems";

export const MINER_DRAG_TYPE = "application/x-ovk-miner";

interface MinerSlot2DProps {
  slotIndex: number;
  userMiner?: UserMiner;
  onPlaceClick?: (slotIndex: number) => void;
  onMinerClick?: (userMiner: UserMiner) => void;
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

export function MinerSlot2D({
  slotIndex,
  userMiner,
  onPlaceClick,
  onMinerClick,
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
  const [isHovered, setIsHovered] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const { minerBuffers, systems } = useGame();
  const { settings } = useSettings();
  const sfx = useSfx();

  const miner = userMiner?.miner as Miner | undefined;
  const isEmpty = !userMiner || !miner;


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
        minerBuffer?.isFull && "pxs-buffer-full",
        minerBuffer?.isFull && animate && "pxs-buffer-full-anim"
      )}
      data-status={isPowerDeficit ? "no_power" : "working"}
      title={slotTitle}
      aria-label={slotTitle}
    >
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
    </div>
  );
}
