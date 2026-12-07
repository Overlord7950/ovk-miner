"use client";

import Link from "next/link";
import { Plus, Server } from "lucide-react";
import { cn } from "@/lib/utils";
import { MAX_RACKS, SHELF_TIERS, SLOTS_PER_RACK, SLOTS_PER_TIER } from "@/lib/game/placement";
import { SceneSlot, type ISlotScene } from "./SceneSlot";

interface RackGridProps {
  rackCount: number;
  scene: ISlotScene;
}

export function RackGrid({ rackCount, scene }: RackGridProps) {
  const extraRacks = Array.from({ length: Math.max(0, rackCount - 1) }, (_, i) => i + 1);
  const isTargeting = scene.targetSlots.size > 0;
  const canBuyMore = rackCount < MAX_RACKS;

  if (extraRacks.length === 0 && !canBuyMore) return null;

  return (
    <div className={cn("px-panel mt-4", isTargeting && "rack-targeting")}>
      <div className="px-panel-head">
        <div className="flex items-center gap-2">
          <span className="px-icon" style={{ "--px-icon": "var(--px-cyan-dk)" } as React.CSSProperties}>
            <Server className="w-4 h-4" />
          </span>
          <span className="px-title text-[9px]">Стеллажи</span>
        </div>
        <span className="px-label">
          {rackCount}/{MAX_RACKS}
        </span>
      </div>

      <div className="px-racks-row">
        {extraRacks.map((rackIndex) => {
          const firstSlot = rackIndex * SLOTS_PER_RACK;
          const used = Array.from({ length: SLOTS_PER_RACK }, (_, i) => firstSlot + i).filter((s) =>
            scene.slotMiners.has(s)
          ).length;
          return (
            <div key={rackIndex} className="px-rack-unit">
              <div className="px-rack-top">
                <span>RACK #{rackIndex + 1}</span>
                <span>
                  {used}/{SLOTS_PER_RACK}
                </span>
              </div>
              <div className="px-rack-body">
                <div className="px-rack-post px-rack-post-l" />
                <div className="px-rack-post px-rack-post-r" />
                {Array.from({ length: SHELF_TIERS }, (_, tier) => (
                  <div key={tier} className="px-rack-tier">
                    {Array.from({ length: SLOTS_PER_TIER }, (_, i) => {
                      const slotIndex = firstSlot + tier * SLOTS_PER_TIER + i;
                      return (
                        <div
                          key={slotIndex}
                          className={cn("rack-cell", scene.slotMiners.has(slotIndex) && "rack-cell-used")}
                        >
                          <span className="rack-cell-num">{slotIndex + 1}</span>
                          <SceneSlot scene={scene} slotIndex={slotIndex} />
                        </div>
                      );
                    })}
                    <div className="px-rack-board" />
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        {canBuyMore && (
          <Link href="/shop#racks" className="px-rack-unit px-rack-buy">
            <Plus className="w-5 h-5" />
            <span>Купить стеллаж</span>
          </Link>
        )}
      </div>
    </div>
  );
}
