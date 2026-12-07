"use client";

import type { UserMiner } from "@/types/game";
import { MinerSlot2D } from "./MinerSlot2D";

/** Общее состояние сцены офиса, которое нужно каждому слоту (полка и стойка) */
export interface ISlotScene {
  slotMiners: Map<number, UserMiner>;
  poweredIds: Set<string>;
  selectedSlot: number | null;
  /** Подсвеченные свободные слоты (идёт установка / перемещение) */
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

/** Слот сцены: майнер / пустая зона + всплывающий доход */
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
      {scene.floatSlot?.slotIndex === slotIndex && (
        <span key={scene.floatSlot.key} className="ovk-float">
          {scene.floatSlot.text}
        </span>
      )}
    </>
  );
}
