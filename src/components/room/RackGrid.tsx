"use client";

import type { UserMiner } from "@/types/game";
import { MinerSlot2D } from "./MinerSlot2D";
import { Server } from "lucide-react";
import { cn } from "@/lib/utils";

interface RackGridProps {
  /** Первый слот, который не помещается на полку в комнате */
  firstSlot: number;
  totalSlots: number;
  slotMiners: Map<number | null, UserMiner>;
  poweredIds: Set<string>;
  selectedSlot: number | null;
  onSlotClick: (slotIndex: number) => void;
  floatSlot: { slotIndex: number; key: number; text: string } | null;
}

/**
 * Серверная стойка-расширение: сетка для слотов сверх полки в комнате.
 * Занятость слота проверяется на сервере (UNIQUE user_id + slot_index).
 */
export function RackGrid({
  firstSlot,
  totalSlots,
  slotMiners,
  poweredIds,
  selectedSlot,
  onSlotClick,
  floatSlot,
}: RackGridProps) {
  const count = totalSlots - firstSlot;
  if (count <= 0) return null;

  const slots = Array.from({ length: count }, (_, i) => firstSlot + i);
  const used = slots.filter((s) => slotMiners.has(s)).length;

  return (
    <div className="px-panel mt-4">
      <div className="px-panel-head">
        <div className="flex items-center gap-2">
          <span className="px-icon" style={{ "--px-icon": "var(--px-cyan-dk)" } as React.CSSProperties}>
            <Server className="w-4 h-4" />
          </span>
          <span className="px-title text-[9px]">Серверная стойка</span>
        </div>
        <span className="px-label">
          {used}/{count}
        </span>
      </div>
      <div className="rack-grid">
        {slots.map((slotIndex) => {
          const userMiner = slotMiners.get(slotIndex);
          return (
            <div
              key={slotIndex}
              className={cn("rack-cell", userMiner && "rack-cell-used")}
              onClick={() => {
                if (!userMiner) onSlotClick(slotIndex);
              }}
            >
              <span className="rack-cell-num">{slotIndex + 1}</span>
              <MinerSlot2D
                slotIndex={slotIndex}
                userMiner={userMiner}
                isSelected={selectedSlot === slotIndex}
                onPlaceClick={onSlotClick}
                isPowerDeficit={userMiner ? !poweredIds.has(userMiner.id) : false}
              />
              {floatSlot?.slotIndex === slotIndex && (
                <span key={floatSlot.key} className="ovk-float">
                  {floatSlot.text}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
