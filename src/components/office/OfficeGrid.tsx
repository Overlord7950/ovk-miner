"use client";

import { useState } from "react";
import { MinerSlot } from "./MinerSlot";
import { InventoryPanel } from "./InventoryPanel";
import { useGame } from "@/context/GameContext";
import { Server, Cpu, Activity, Package } from "lucide-react";
import { cn } from "@/lib/utils";

export function OfficeGrid() {
  const { profile, stats, isLoading, error } = useGame();
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-dark-border bg-gradient-to-b from-dark-card to-dark-bg p-6">
        <div className="animate-pulse">
          <div className="h-8 bg-dark-border/20 rounded-lg w-48 mb-6" />
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="aspect-square bg-dark-border/20 rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-dark-card p-8 text-center">
        <p className="text-red-400">{error}</p>
      </div>
    );
  }

  if (!profile || !stats) {
    return (
      <div className="rounded-2xl border border-dark-border bg-dark-card p-8 text-center text-dark-muted">
        <p>Данные офиса не загружены</p>
      </div>
    );
  }

  const totalSlots = profile.office_slots;
  const slots = Array.from({ length: totalSlots }, (_, i) => i);
  const slotMiners = new Map(
    stats.placedMiners
      .filter((um) => um.slot_index !== null)
      .map((um) => [um.slot_index, um])
  );

  const handleSlotClick = (slotIndex: number) => {
    setSelectedSlot(slotIndex);
  };

  const handlePlaced = () => {
    setSelectedSlot(null);
  };

  const rows = Math.ceil(totalSlots / 3);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-dark-border bg-gradient-to-b from-dark-card to-dark-bg overflow-hidden">
        <div className="p-4 border-b border-dark-border bg-dark-card/50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-ovk-500/20 to-ovk-600/10 flex items-center justify-center border border-ovk-500/20">
                <Cpu className="w-5 h-5 text-ovk-400" />
              </div>
              <div>
                <h2 className="font-bold text-lg">Серверная стойка</h2>
                <p className="text-xs text-dark-muted">Установленное оборудование</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-ovk-500/10 border border-ovk-500/20">
                <Activity className={cn("w-4 h-4", stats.usedSlots > 0 ? "text-ovk-400 animate-pulse" : "text-dark-muted")} />
                <span className="text-sm font-medium">
                  <span className="text-ovk-400">{stats.usedSlots}</span>
                  <span className="text-dark-muted">/{totalSlots}</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 md:p-6">
          <div className="relative">
            <div className="absolute inset-0 bg-gradient-to-b from-ovk-500/5 via-transparent to-transparent rounded-xl pointer-events-none" />

            <div className="space-y-4">
              {Array.from({ length: rows }).map((_, rowIndex) => (
                <div key={rowIndex} className="relative">
                  <div className="absolute -left-2 top-1/2 -translate-y-1/2 w-1 h-8 bg-gradient-to-b from-dark-border via-dark-muted/30 to-dark-border rounded-full" />
                  <div className="absolute -right-2 top-1/2 -translate-y-1/2 w-1 h-8 bg-gradient-to-b from-dark-border via-dark-muted/30 to-dark-border rounded-full" />

                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
                    {slots.slice(rowIndex * 3, (rowIndex + 1) * 3).map((slotIndex) => (
                      <div key={slotIndex} className="relative">
                        <div className="absolute -top-2 left-3 px-2 py-0.5 rounded-b-md bg-dark-border text-[10px] font-mono text-dark-muted z-10">
                          #{String(slotIndex + 1).padStart(2, "0")}
                        </div>
                        <MinerSlot
                          slotIndex={slotIndex}
                          userMiner={slotMiners.get(slotIndex)}
                          onPlaceClick={handleSlotClick}
                          isSelected={selectedSlot === slotIndex}
                        />
                      </div>
                    ))}
                  </div>

                  {rowIndex < rows - 1 && (
                    <div className="mt-4 h-px bg-gradient-to-r from-transparent via-dark-border to-transparent" />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {stats.usedSlots === 0 && (
          <div className="px-6 pb-6">
            <div className="rounded-xl border border-dashed border-dark-border bg-dark-bg/30 p-6 text-center">
              <Server className="w-12 h-12 text-dark-muted/50 mx-auto mb-3" />
              <p className="text-dark-muted font-medium">Стойка пуста</p>
              <p className="text-sm text-dark-muted/70 mt-1">
                Нажмите на слот, чтобы установить майнер из инвентаря
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-dark-border bg-gradient-to-b from-dark-card to-dark-bg overflow-hidden">
        <div className="p-4 border-b border-dark-border bg-dark-card/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500/20 to-purple-600/10 flex items-center justify-center border border-purple-500/20">
              <Package className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <h2 className="font-bold text-lg">Инвентарь</h2>
              <p className="text-xs text-dark-muted">
                {stats.inventoryMiners.length > 0
                  ? `${stats.inventoryMiners.length} майнер(ов) готово к установке`
                  : "Купите майнеры в магазине"}
              </p>
            </div>
          </div>
        </div>

        <InventoryPanel
          selectedSlot={selectedSlot}
          onPlaced={handlePlaced}
          onCancel={() => setSelectedSlot(null)}
        />
      </div>
    </div>
  );
}
