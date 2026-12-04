"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useGame } from "@/context/GameContext";
import { placeMiner, sellMiner } from "@/actions/miners";
import { MinerVisual } from "@/components/miners/MinerVisual";
import { formatOVKRate, formatPower, formatOVK, getTierColor } from "@/lib/utils";
import type { UserMiner, Miner } from "@/types/game";
import { TrendingUp, Zap, Package, Trash2, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface InventoryPanelProps {
  selectedSlot: number | null;
  onPlaced: () => void;
  onCancel: () => void;
}

export function InventoryPanel({ selectedSlot, onPlaced, onCancel }: InventoryPanelProps) {
  const { stats, updateUserMiner, removeUserMiner, refreshProfile } = useGame();
  const [placingId, setPlacingId] = useState<string | null>(null);
  const [sellingId, setSellingId] = useState<string | null>(null);

  if (!stats) return null;

  const inventoryMiners = stats.inventoryMiners;

  const handlePlace = async (userMiner: UserMiner) => {
    if (selectedSlot === null || placingId) return;

    setPlacingId(userMiner.id);
    try {
      const result = await placeMiner(userMiner.id, selectedSlot);
      if (result.success) {
        updateUserMiner(userMiner.id, { slot_index: selectedSlot });
        onPlaced();
      }
    } catch (err) {
      console.error("Error placing miner:", err);
    } finally {
      setPlacingId(null);
    }
  };

  const handleSell = async (userMiner: UserMiner) => {
    if (sellingId) return;

    const miner = userMiner.miner as Miner;
    const sellPrice = miner.price_ovk * 0.5;

    if (!confirm(`Продать ${miner.name} за ${formatOVK(sellPrice)} OVK?`)) {
      return;
    }

    setSellingId(userMiner.id);
    try {
      const result = await sellMiner(userMiner.id);
      if (result.success) {
        removeUserMiner(userMiner.id);
        await refreshProfile();
      }
    } catch (err) {
      console.error("Error selling miner:", err);
    } finally {
      setSellingId(null);
    }
  };

  return (
    <div className="p-4">
      {selectedSlot !== null && (
        <div className="mb-4 p-3 rounded-xl bg-ovk-500/10 border border-ovk-500/20 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowRight className="w-4 h-4 text-ovk-400" />
            <span className="text-sm text-ovk-400 font-medium">
              Выберите майнер для слота #{selectedSlot + 1}
            </span>
          </div>
          <Button variant="ghost" size="sm" onClick={onCancel} className="text-xs">
            Отмена
          </Button>
        </div>
      )}

      {inventoryMiners.length === 0 ? (
        <div className="text-center py-8">
          <div className="w-16 h-16 rounded-2xl bg-dark-bg/50 flex items-center justify-center mx-auto mb-4">
            <Package className="w-8 h-8 text-dark-muted/50" />
          </div>
          <p className="text-dark-muted font-medium">Инвентарь пуст</p>
          <p className="text-sm text-dark-muted/70 mt-1">
            Купите майнеры в магазине, чтобы установить их
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {inventoryMiners.map((userMiner) => {
            const miner = userMiner.miner as Miner;
            const isPlacing = placingId === userMiner.id;
            const isSelling = sellingId === userMiner.id;

            const tierColors = {
              1: "from-slate-500/10 to-slate-600/5 border-slate-500/20",
              2: "from-blue-500/10 to-blue-600/5 border-blue-500/20",
              3: "from-purple-500/10 to-purple-600/5 border-purple-500/20",
              4: "from-orange-500/10 to-orange-600/5 border-orange-500/20",
              5: "from-red-500/10 to-red-600/5 border-red-500/20",
              6: "from-pink-500/10 to-pink-600/5 border-pink-500/20",
              7: "from-teal-500/10 to-teal-600/5 border-teal-500/20",
              8: "from-amber-500/10 to-amber-600/5 border-amber-500/20",
              9: "from-cyan-500/10 to-cyan-600/5 border-cyan-500/20",
              10: "from-yellow-500/10 to-yellow-600/5 border-yellow-500/30",
            };

            const tierColor = tierColors[miner.tier as keyof typeof tierColors] || tierColors[1];

            return (
              <div
                key={userMiner.id}
                onClick={() => selectedSlot !== null && handlePlace(userMiner)}
                className={cn(
                  "p-4 rounded-xl border transition-all duration-200",
                  "bg-gradient-to-br",
                  tierColor,
                  selectedSlot !== null && "cursor-pointer hover:scale-[1.02] hover:shadow-lg"
                )}
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="rounded-lg bg-dark-bg/50 p-1.5 border border-white/5">
                    <MinerVisual
                      minerId={miner.id}
                      tier={miner.tier}
                      isActive={false}
                      size="sm"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm truncate">{miner.name}</div>
                    <div className={cn("text-xs font-medium", getTierColor(miner.tier))}>
                      Tier {miner.tier}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs mb-3">
                  <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-ovk-500/10 text-ovk-400">
                    <TrendingUp className="w-3 h-3" />
                    <span>{formatOVKRate(miner.ovk_per_minute)}/мин</span>
                  </div>
                  <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-yellow-500/10 text-yellow-400">
                    <Zap className="w-3 h-3" />
                    <span>{formatPower(miner.power_watts)}</span>
                  </div>
                </div>

                <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                  {selectedSlot !== null ? (
                    <Button
                      size="sm"
                      className="flex-1 bg-gradient-to-r from-ovk-600 to-ovk-500"
                      onClick={() => handlePlace(userMiner)}
                      isLoading={isPlacing}
                      disabled={isPlacing}
                    >
                      <ArrowRight className="w-3 h-3 mr-1" />
                      Установить
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1 hover:bg-red-500/20 hover:text-red-400 hover:border-red-500/30"
                      onClick={() => handleSell(userMiner)}
                      isLoading={isSelling}
                      disabled={isSelling}
                    >
                      <Trash2 className="w-3 h-3 mr-1" />
                      Продать • {formatOVK(miner.price_ovk * 0.5)}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
