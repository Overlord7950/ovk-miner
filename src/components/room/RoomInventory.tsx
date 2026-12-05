"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatOVKRate, formatPower, getTierColor } from "@/lib/utils";
import type { UserMiner, Miner } from "@/types/game";
import { placeMiner } from "@/actions/miners";
import { useGame } from "@/context/GameContext";
import { MinerVisual } from "@/components/miners/MinerVisual";
import { Package, Loader2, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface RoomInventoryProps {
  selectedSlot: number | null;
  onPlaced: () => void;
  onCancel: () => void;
}

export function RoomInventory({ selectedSlot, onPlaced, onCancel }: RoomInventoryProps) {
  const { stats, updateUserMiner, refreshProfile } = useGame();
  const [placingId, setPlacingId] = useState<string | null>(null);

  if (!stats) return null;

  const inventoryMiners = stats.inventoryMiners || [];

  const handlePlace = async (userMiner: UserMiner) => {
    if (selectedSlot === null || placingId) return;

    setPlacingId(userMiner.id);
    try {
      const result = await placeMiner(userMiner.id, selectedSlot);
      if (result.success) {
        updateUserMiner(userMiner.id, { slot_index: selectedSlot });
        await refreshProfile();
        onPlaced();
      }
    } catch (err) {
      console.error("Error placing miner:", err);
    } finally {
      setPlacingId(null);
    }
  };

  const isSelecting = selectedSlot !== null;

  return (
    <div className={cn(
      "mt-4 rounded-2xl border-2 overflow-hidden transition-all duration-300",
      isSelecting
        ? "border-ovk-500/50 bg-gradient-to-r from-ovk-500/10 via-dark-card to-ovk-500/10"
        : "border-dark-border bg-dark-card"
    )}>
      <div className="p-3 md:p-4 border-b border-dark-border flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={cn(
            "w-10 h-10 rounded-xl flex items-center justify-center transition-all",
            isSelecting
              ? "bg-ovk-500/20 border border-ovk-500/30"
              : "bg-purple-500/20 border border-purple-500/30"
          )}>
            <Package className={cn(
              "w-5 h-5",
              isSelecting ? "text-ovk-400" : "text-purple-400"
            )} />
          </div>
          <div>
            <h3 className="font-bold text-sm md:text-base">
              {isSelecting ? `Выберите майнер для слота #${selectedSlot! + 1}` : "Инвентарь"}
            </h3>
            <p className="text-xs text-dark-muted">
              {inventoryMiners.length > 0
                ? `${inventoryMiners.length} майнер(ов)`
                : "Пусто — купите в магазине"}
            </p>
          </div>
        </div>

        {isSelecting && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onCancel}
            className="flex items-center gap-1"
          >
            <X className="w-4 h-4" />
            <span className="hidden md:inline">Отмена</span>
          </Button>
        )}
      </div>

      {inventoryMiners.length > 0 ? (
        <div className="p-3 md:p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 md:gap-3 max-h-[300px] overflow-y-auto scrollbar-hide">
          {inventoryMiners.map((userMiner) => {
            const miner = userMiner.miner as Miner;
            const isPlacing = placingId === userMiner.id;

            return (
              <button
                key={userMiner.id}
                onClick={() => handlePlace(userMiner)}
                disabled={!isSelecting || isPlacing}
                className={cn(
                  "inventory-item-2d group",
                  isSelecting && "inventory-item-2d-active",
                  isPlacing && "inventory-item-2d-placing"
                )}
              >
                <div className={cn(
                  "inventory-item-tier",
                  getTierColor(miner.tier)
                )}>
                  T{miner.tier}
                </div>

                <div className="inventory-item-visual">
                  <MinerVisual
                    minerId={miner.id}
                    tier={miner.tier}
                    isActive={false}
                    size="sm"
                  />
                </div>

                <div className="inventory-item-name">{miner.name}</div>

                <div className="inventory-item-stats">
                  <span className="text-ovk-400">{formatOVKRate(miner.ovk_per_minute)}</span>
                  <span className="text-yellow-400">{formatPower(miner.power_watts)}</span>
                </div>

                {isSelecting && (
                  <div className={cn(
                    "inventory-item-action",
                    "opacity-0 group-hover:opacity-100"
                  )}>
                    {isPlacing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <ArrowRight className="w-4 h-4" />
                        <span>Установить</span>
                      </>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="p-8 text-center text-dark-muted">
          <Package className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm">Инвентарь пуст</p>
          <p className="text-xs mt-1">Купите майнеры в магазине</p>
        </div>
      )}
    </div>
  );
}
