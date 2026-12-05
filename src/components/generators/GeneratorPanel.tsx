"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useGame } from "@/context/GameContext";
import { GeneratorSlot } from "./GeneratorSlot";
import { GeneratorShopModal } from "./GeneratorShopModal";
import { formatOVK, formatPower } from "@/lib/utils";
import { getGeneratorSlotUpgradeCost } from "@/lib/game/economy";
import { upgradeGeneratorSlots } from "@/actions/generators";
import { Zap, Plus, AlertTriangle, Gauge } from "lucide-react";
import { cn } from "@/lib/utils";

export function GeneratorPanel() {
  const { profile, stats, generators, userGenerators, isLoading, error, updateProfile } = useGame();
  const [isUpgradingSlot, setIsUpgradingSlot] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [showShopModal, setShowShopModal] = useState(false);

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-dark-border bg-gradient-to-b from-dark-card to-dark-bg p-6 animate-pulse">
        <div className="h-8 bg-dark-border/20 rounded-lg w-48 mb-4" />
        <div className="grid grid-cols-4 gap-3">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="aspect-square bg-dark-border/20 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !profile || !stats) {
    return null;
  }

  const unlockedSlots = profile.unlocked_gen_slots;
  const slots = [1, 2, 3, 4];

  const generatorMap = new Map(
    userGenerators.map((ug) => [
      ug.slot_index,
      {
        ...ug,
        generator: generators.find((g) => g.id === ug.generator_id),
      },
    ])
  );

  const slotCost = getGeneratorSlotUpgradeCost(unlockedSlots);
  const canAffordSlot = profile.balance_ovk >= slotCost;
  const maxSlots = unlockedSlots >= 4;

  const powerPercent = stats.availablePowerWatts > 0
    ? (stats.totalPowerWatts / stats.availablePowerWatts) * 100
    : 0;

  const handleUpgradeSlot = async () => {
    if (isUpgradingSlot || !canAffordSlot || maxSlots) return;
    setIsUpgradingSlot(true);
    try {
      const result = await upgradeGeneratorSlots();
      if (result.success) {
        updateProfile({
          balance_ovk: result.newBalance,
          unlocked_gen_slots: result.newGenSlots,
        });
      } else {
        alert(result.message);
      }
    } catch (err) {
      console.error("Error upgrading generator slot:", err);
    } finally {
      setIsUpgradingSlot(false);
    }
  };

  const handleSlotClick = (slotIndex: number) => {
    setSelectedSlot(slotIndex);
    setShowShopModal(true);
  };

  const handleShopClose = () => {
    setShowShopModal(false);
    setSelectedSlot(null);
  };

  return (
    <>
      <div className="rounded-2xl border border-dark-border bg-gradient-to-b from-dark-card to-dark-bg overflow-hidden">
        <div className="p-4 border-b border-dark-border bg-dark-card/50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-yellow-500/20 to-orange-600/10 flex items-center justify-center border border-yellow-500/20">
                <Zap className="w-5 h-5 text-yellow-400" />
              </div>
              <div>
                <h2 className="font-bold text-lg">Генераторы</h2>
                <p className="text-xs text-dark-muted">Источники энергии для майнеров</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
                <Zap className={cn("w-4 h-4", stats.availablePowerWatts > 0 ? "text-yellow-400 animate-pulse" : "text-dark-muted")} />
                <span className="text-sm font-medium">
                  <span className="text-yellow-400">{formatPower(stats.availablePowerWatts)}</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4">
          {stats.isPowerDeficit && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0" />
              <div>
                <div className="text-sm font-medium text-red-400">Недостаток мощности!</div>
                <div className="text-xs text-red-300/70">
                  Добыча снижена до 50%. Установите мощнее генераторы.
                </div>
              </div>
            </div>
          )}

          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-dark-muted">Потребление / Выработка</span>
              <div className="flex items-center gap-1">
                <Gauge className="w-4 h-4 text-yellow-400/60" />
                <span className={cn(
                  "text-sm font-bold",
                  stats.isPowerDeficit ? "text-red-400" : "text-yellow-400"
                )}>
                  {powerPercent.toFixed(0)}%
                </span>
              </div>
            </div>
            <div className="relative h-3 bg-dark-bg rounded-full overflow-hidden">
              <div
                className={cn(
                  "absolute inset-y-0 left-0 rounded-full transition-all duration-500",
                  powerPercent > 100
                    ? "bg-gradient-to-r from-red-600 to-red-400"
                    : powerPercent > 80
                    ? "bg-gradient-to-r from-yellow-600 to-yellow-400"
                    : "bg-gradient-to-r from-green-600 to-green-400"
                )}
                style={{ width: `${Math.min(powerPercent, 100)}%` }}
              />
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
            </div>
            <div className="flex justify-between text-xs text-dark-muted mt-1">
              <span>{formatPower(stats.totalPowerWatts)} используется</span>
              <span>{formatPower(stats.availablePowerWatts)} доступно</span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3">
            {slots.map((slotIndex) => {
              const isUnlocked = slotIndex <= unlockedSlots;
              const userGen = generatorMap.get(slotIndex);

              return (
                <GeneratorSlot
                  key={slotIndex}
                  slotIndex={slotIndex}
                  userGenerator={userGen}
                  isUnlocked={isUnlocked}
                  onUpgradeClick={handleUpgradeSlot}
                  onSlotClick={handleSlotClick}
                  isSelected={selectedSlot === slotIndex}
                />
              );
            })}
          </div>

          {!maxSlots && (
            <div className="mt-4 pt-4 border-t border-dark-border">
              <Button
                size="sm"
                variant={canAffordSlot ? "primary" : "secondary"}
                className={cn(
                  "w-full",
                  canAffordSlot && "bg-gradient-to-r from-yellow-600 to-orange-500 hover:from-yellow-500 hover:to-orange-400"
                )}
                onClick={handleUpgradeSlot}
                isLoading={isUpgradingSlot}
                disabled={!canAffordSlot || isUpgradingSlot}
              >
                <Plus className="w-4 h-4 mr-1" />
                Разблокировать слот {unlockedSlots + 1} • {formatOVK(slotCost)} OVK
              </Button>
            </div>
          )}
        </div>
      </div>

      {showShopModal && (
        <GeneratorShopModal
          selectedSlot={selectedSlot}
          onClose={handleShopClose}
        />
      )}
    </>
  );
}
