"use client";

import { Server } from "lucide-react";
import { cn } from "@/lib/utils";
import { SceneSlot, type ISlotScene } from "./SceneSlot";

interface RackGridProps {
  /** Первый слот, который не помещается на полку в комнате */
  firstSlot: number;
  /** Доступные слоты офиса (уже ограничены MAX_OFFICE_SLOTS) */
  totalSlots: number;
  scene: ISlotScene;
}

/**
 * Серверная стойка-расширение: сетка для слотов сверх полки в комнате.
 * Занятость слота проверяется на сервере (UNIQUE user_id + slot_index).
 */
export function RackGrid({ firstSlot, totalSlots, scene }: RackGridProps) {
  const count = totalSlots - firstSlot;
  if (count <= 0) return null;

  const slots = Array.from({ length: count }, (_, i) => firstSlot + i);
  const used = slots.filter((s) => scene.slotMiners.has(s)).length;
  const isTargeting = scene.targetSlots.size > 0;

  return (
    <div className={cn("px-panel mt-4", isTargeting && "rack-targeting")}>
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
          const isUsed = scene.slotMiners.has(slotIndex);
          return (
            <div key={slotIndex} className={cn("rack-cell", isUsed && "rack-cell-used")}>
              <span className="rack-cell-num">{slotIndex + 1}</span>
              <SceneSlot scene={scene} slotIndex={slotIndex} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
