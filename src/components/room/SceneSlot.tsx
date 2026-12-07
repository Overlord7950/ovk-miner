"use client";

import { cn } from "@/lib/utils";
import type { UserMiner } from "@/types/game";
import { MinerSlot2D } from "./MinerSlot2D";

export interface ISlotScene {
  slotMiners: Map<number, UserMiner>;
  poweredIds: Set<string>;
  bufferFill: number;
  selectedSlot: number | null;
  targetSlots: Set<number>;
  movingId: string | null;
  focusedId: string | null;
  pendingId: string | null;
  landedSlot: { slot: number; key: number } | null;
  floatSlot: { slotIndex: number; key: number; text: string } | null;
  onEmptyClick: (slotIndex: number) => void;
  onMinerClick: (userMiner: UserMiner) => void;
  onRemove: (userMiner: UserMiner) => void;
  onDropMiner: (userMinerId: string, slotIndex: number) => void;
  onDragStartMiner: (userMinerId: string) => void;
  onDragEndMiner: () => void;
}

interface SceneSlotProps {
  scene: ISlotScene;
  slotIndex: number;
  isLocked?: boolean;
}

export function SceneSlot({ scene, slotIndex, isLocked }: SceneSlotProps) {
  const userMiner = scene.slotMiners.get(slotIndex);
  const landedKey = scene.landedSlot?.slot === slotIndex ? scene.landedSlot.key : undefined;

  return (
    <>
      <MinerSlot2D
        slotIndex={slotIndex}
        userMiner={userMiner}
        isLocked={isLocked}
        isSelected={scene.selectedSlot === slotIndex}
        isTarget={!isLocked && !userMiner && scene.targetSlots.has(slotIndex)}
        isPowerDeficit={userMiner ? !scene.poweredIds.has(userMiner.id) : false}
        isMoving={!!userMiner && scene.movingId === userMiner.id}
        isFocused={!!userMiner && scene.focusedId === userMiner.id}
        isPending={!!userMiner && scene.pendingId === userMiner.id}
        landedKey={landedKey}
        onPlaceClick={scene.onEmptyClick}
        onMinerClick={scene.onMinerClick}
        onRemove={scene.onRemove}
        onDropMiner={scene.onDropMiner}
        onDragStartMiner={scene.onDragStartMiner}
        onDragEndMiner={scene.onDragEndMiner}
      />
      {userMiner && (
        <span
          className={cn(
            "slot-buffer",
            !scene.poweredIds.has(userMiner.id) && "slot-buffer-deficit",
            scene.bufferFill >= 0.999 && "slot-buffer-full"
          )}
          aria-hidden="true"
        >
          <i style={{ width: `${Math.round(scene.bufferFill * 100)}%` }} />
        </span>
      )}
      {scene.floatSlot?.slotIndex === slotIndex && (
        <span key={scene.floatSlot.key} className="ovk-float">
          {scene.floatSlot.text}
        </span>
      )}
    </>
  );
}
