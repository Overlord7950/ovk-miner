"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useGame } from "@/context/GameContext";
import { GeneratorVisual } from "@/components/generators/GeneratorVisual";
import { purchaseGenerator, replaceGenerator, upgradeGeneratorSlots } from "@/actions/generators";
import { formatOVK, formatPower, getTierColor, cn } from "@/lib/utils";
import { getGeneratorSlotUpgradeCost } from "@/lib/game/economy";
import { getGeneratorOutput } from "@/lib/game/upgrades";
import { UpgradeBadge } from "@/components/miners/UpgradeBadge";
import type { Generator } from "@/types/game";
import { Zap, ShoppingCart, Lock, Plus, Check } from "lucide-react";

export function GeneratorShopSection() {
  const { profile, generators, userGenerators, updateProfile, refreshProfile, refreshGenerators } = useGame();
  const [purchasingId, setPurchasingId] = useState<number | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [isUnlockingSlot, setIsUnlockingSlot] = useState(false);

  if (!profile) return null;

  const balance = profile.balance_ovk;
  const unlockedSlots = profile.unlocked_gen_slots;
  const maxSlots = 4;

  const generatorMap = new Map(
    userGenerators.map((ug) => [
      ug.slot_index,
      {
        ...ug,
        generator: generators.find((g) => g.id === ug.generator_id),
      },
    ])
  );

  const slotUnlockCost = getGeneratorSlotUpgradeCost(unlockedSlots);
  const canAffordSlotUnlock = balance >= slotUnlockCost;
  const canUnlockMore = unlockedSlots < maxSlots;

  const handleUnlockSlot = async () => {
    if (isUnlockingSlot || !canAffordSlotUnlock || !canUnlockMore) return;
    setIsUnlockingSlot(true);
    try {
      const result = await upgradeGeneratorSlots();
      if (result.success) {
        updateProfile({
          balance_ovk: result.newBalance,
          unlocked_gen_slots: result.newGenSlots,
        });
        await refreshProfile();
      } else {
        alert(result.message);
      }
    } catch (err) {
      console.error("Error unlocking slot:", err);
    } finally {
      setIsUnlockingSlot(false);
    }
  };

  const handlePurchase = async (generator: Generator) => {
    if (purchasingId !== null || selectedSlot === null) return;

    setPurchasingId(generator.id);
    try {
      const currentGenerator = userGenerators.find((ug) => ug.slot_index === selectedSlot);
      let result;

      if (currentGenerator) {
        result = await replaceGenerator(selectedSlot, generator.id);
      } else {
        result = await replaceGenerator(selectedSlot, generator.id);
      }

      if (result.success && result.newBalance !== undefined) {
        updateProfile({ balance_ovk: result.newBalance });
        await Promise.all([refreshProfile(), refreshGenerators()]);
        setSelectedSlot(null);
      } else {
        alert(result.message);
      }
    } catch (err) {
      console.error("Error purchasing generator:", err);
      alert("Ошибка покупки генератора");
    } finally {
      setPurchasingId(null);
    }
  };

  const sortedGenerators = [...generators].sort((a, b) => a.id - b.id);

  return (
    <div className="pxl-section">
      <div className="pxl-section-header">
        <div className="pxl-section-icon pxl-section-icon-yellow">
          <Zap className="w-5 h-5 md:w-6 md:h-6" />
        </div>
        <div>
          <h2 className="pxl-section-title">Генераторы</h2>
          <p className="pxl-section-subtitle">Покупайте генераторы для питания майнеров</p>
        </div>
      </div>

      <div className="pxl-slots-panel">
        <div className="pxl-slots-header">
          <span className="pxl-slots-title">Слоты генераторов</span>
          <span className="pxl-slots-count">{unlockedSlots}/{maxSlots}</span>
        </div>

        <div className="pxl-slots-grid">
          {[1, 2, 3, 4].map((slotIndex) => {
            const isUnlocked = slotIndex <= unlockedSlots;
            const userGen = generatorMap.get(slotIndex);
            const gen = userGen?.generator;
            const isSelected = selectedSlot === slotIndex;

            return (
              <button
                key={slotIndex}
                onClick={() => isUnlocked && setSelectedSlot(isSelected ? null : slotIndex)}
                disabled={!isUnlocked}
                className={cn(
                  "pxl-gen-slot",
                  isUnlocked ? "pxl-gen-slot-unlocked" : "pxl-gen-slot-locked",
                  isSelected && "pxl-gen-slot-selected",
                  gen && "pxl-gen-slot-filled"
                )}
              >
                {!isUnlocked ? (
                  <Lock className="w-4 h-4 md:w-5 md:h-5 text-gray-500" />
                ) : gen ? (
                  <>
                    <GeneratorVisual
                      generatorId={gen.id}
                      tier={gen.tier}
                      iconKey={gen.icon_key}
                      imageUrl={gen.image_url}
                      isActive={true}
                      size="sm"
                    />
                    <div className="pxl-gen-slot-info">
                      <span className="pxl-gen-slot-name">{gen.name}</span>
                      <span className="pxl-gen-slot-power">
                        {formatPower(getGeneratorOutput(gen, userGen?.upgrade_level))}
                        <UpgradeBadge level={userGen?.upgrade_level} className="ml-1" />
                      </span>
                    </div>
                    {isSelected && (
                      <div className="pxl-gen-slot-check">
                        <Check className="w-3 h-3" />
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <Plus className={cn(
                      "w-5 h-5 md:w-6 md:h-6",
                      isSelected ? "text-yellow-400" : "text-gray-500"
                    )} />
                    <span className="text-[10px] md:text-xs text-gray-500">
                      {isSelected ? "Выбран" : "Пустой"}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>

        {canUnlockMore && (
          <Button
            className="w-full mt-3 pxl-btn-unlock"
            onClick={handleUnlockSlot}
            isLoading={isUnlockingSlot}
            disabled={!canAffordSlotUnlock || isUnlockingSlot}
            variant={canAffordSlotUnlock ? "primary" : "secondary"}
          >
            <Lock className="w-4 h-4 mr-2" />
            Разблокировать слот • {formatOVK(slotUnlockCost)} OVK
          </Button>
        )}
      </div>

      {selectedSlot && (
        <div className="pxl-select-hint">
          <Zap className="w-4 h-4 text-yellow-400" />
          <span>Выберите генератор для слота #{selectedSlot}</span>
        </div>
      )}

      <div className="pxl-generators-grid">
        {sortedGenerators.map((generator) => {
          const canAfford = balance >= generator.price_ovk;
          const isPurchasing = purchasingId === generator.id;
          const isInstalled = userGenerators.some(
            (ug) => ug.slot_index === selectedSlot && ug.generator_id === generator.id
          );

          return (
            <div
              key={generator.id}
              className={cn(
                "pxl-gen-card",
                canAfford && !isInstalled && "pxl-gen-card-affordable",
                !canAfford && "pxl-gen-card-expensive",
                isInstalled && "pxl-gen-card-installed"
              )}
            >
              <div className={cn("pxl-gen-card-header", `pxl-tier-${generator.tier}`)}>
                <div className="pxl-gen-card-visual">
                  <GeneratorVisual
                    generatorId={generator.id}
                    tier={generator.tier}
                    iconKey={generator.icon_key}
                    imageUrl={generator.image_url}
                    isActive={false}
                    size="md"
                  />
                </div>
                <div className={cn("pxl-gen-card-tier", getTierColor(generator.tier))}>
                  T{generator.tier}
                </div>
              </div>

              <div className="pxl-gen-card-body">
                <div className="pxl-gen-card-name">{generator.name}</div>

                <div className="pxl-gen-card-stat">
                  <Zap className="w-4 h-4 text-yellow-400" />
                  <span className="pxl-gen-card-power">{formatPower(generator.power_output_watts)}</span>
                </div>

                <div className="pxl-gen-card-price">
                  <span className="pxl-gen-card-price-value">{formatOVK(generator.price_ovk)}</span>
                  <span className="pxl-gen-card-price-label">OVK</span>
                </div>

                <Button
                  className="w-full pxl-btn-buy"
                  onClick={() => handlePurchase(generator)}
                  disabled={!canAfford || isPurchasing || isInstalled || selectedSlot === null}
                  isLoading={isPurchasing}
                  variant={canAfford && !isInstalled && selectedSlot ? "primary" : "secondary"}
                >
                  {isInstalled ? (
                    "Установлен"
                  ) : selectedSlot === null ? (
                    "Выберите слот"
                  ) : (
                    <>
                      <ShoppingCart className="w-4 h-4 mr-1" />
                      {canAfford ? "Купить" : "Мало OVK"}
                    </>
                  )}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
