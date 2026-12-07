"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useGame } from "@/context/GameContext";
import { GeneratorVisual } from "./GeneratorVisual";
import { purchaseGenerator, replaceGenerator } from "@/actions/generators";
import { formatOVK, formatPower, getTierColor, getTierBgColor } from "@/lib/utils";
import type { Generator, UserGenerator } from "@/types/game";
import { Zap, X, ShoppingCart, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface GeneratorShopModalProps {
  selectedSlot: number | null;
  onClose: () => void;
}

export function GeneratorShopModal({ selectedSlot, onClose }: GeneratorShopModalProps) {
  const { profile, generators, userGenerators, updateProfile, refreshProfile } = useGame();
  const [purchasingId, setPurchasingId] = useState<number | null>(null);

  if (!profile) return null;

  const balance = profile.balance_ovk;

  const currentGenerator = userGenerators.find((ug) => ug.slot_index === selectedSlot);
  const currentGeneratorData = currentGenerator
    ? generators.find((g) => g.id === currentGenerator.generator_id)
    : null;

  const handlePurchase = async (generator: Generator) => {
    if (purchasingId !== null) return;

    setPurchasingId(generator.id);
    try {
      let result;

      if (selectedSlot && currentGenerator) {
        result = await replaceGenerator(selectedSlot, generator.id);
      } else if (selectedSlot) {
        result = await replaceGenerator(selectedSlot, generator.id);
      } else {
        result = await purchaseGenerator(generator.id);
      }

      if (result.success && result.newBalance !== undefined) {
        updateProfile({ balance_ovk: result.newBalance });
        await refreshProfile();
        onClose();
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-4xl max-h-[90vh] rounded-2xl border border-dark-border bg-dark-card overflow-hidden flex flex-col">
        <div className="p-4 border-b border-dark-border bg-dark-card/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-yellow-500/20 to-orange-600/10 flex items-center justify-center border border-yellow-500/20">
              <Zap className="w-5 h-5 text-yellow-400" />
            </div>
            <div>
              <h2 className="font-bold text-lg">Магазин генераторов</h2>
              <p className="text-xs text-dark-muted">
                {selectedSlot
                  ? `Выберите генератор для слота #${selectedSlot}`
                  : "Выберите генератор для покупки"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-dark-muted">Баланс</div>
              <div className="text-lg font-bold text-ovk-400 font-mono">
                {formatOVK(balance)} OVK
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-dark-border transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {currentGeneratorData && (
          <div className="p-4 border-b border-dark-border bg-yellow-500/5">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-dark-bg/50 p-2 border border-white/5">
                <GeneratorVisual
                  generatorId={currentGeneratorData.id}
                  tier={currentGeneratorData.tier}
                  iconKey={currentGeneratorData.icon_key}
                  imageUrl={currentGeneratorData.image_url}
                  isActive={true}
                  size="sm"
                />
              </div>
              <div>
                <div className="text-sm font-medium text-yellow-400">Текущий генератор в слоте #{selectedSlot}</div>
                <div className="font-semibold">{currentGeneratorData.name}</div>
                <div className="text-xs text-dark-muted flex items-center gap-2">
                  <span className={getTierColor(currentGeneratorData.tier)}>Tier {currentGeneratorData.tier}</span>
                  <span>•</span>
                  <span className="text-yellow-400">{formatPower(currentGeneratorData.power_output_watts)}</span>
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2 text-sm text-dark-muted">
                <ArrowRight className="w-4 h-4" />
                <span>Будет заменён</span>
              </div>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {sortedGenerators.map((generator) => {
              const canAfford = balance >= generator.price_ovk;
              const isPurchasing = purchasingId === generator.id;
              const isCurrent = currentGeneratorData?.id === generator.id;

              return (
                <div
                  key={generator.id}
                  className={cn(
                    "rounded-xl border border-dark-border overflow-hidden",
                    "bg-dark-card transition-all duration-300",
                    "hover:border-dark-border/80",
                    canAfford && !isCurrent && "hover:scale-[1.02] hover:shadow-lg hover:shadow-yellow-500/10",
                    !canAfford && "opacity-70",
                    isCurrent && "ring-2 ring-yellow-500/50"
                  )}
                >
                  <div className={cn("px-4 py-3 relative", getTierBgColor(generator.tier))}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="rounded-lg bg-dark-bg/50 p-1 border border-white/5">
                          <GeneratorVisual
                            generatorId={generator.id}
                            tier={generator.tier}
                            iconKey={generator.icon_key}
                            imageUrl={generator.image_url}
                            isActive={false}
                            size="sm"
                          />
                        </div>
                        <div>
                          <div className="font-semibold text-sm">{generator.name}</div>
                          <div className={cn("text-xs font-medium", getTierColor(generator.tier))}>
                            Tier {generator.tier} · #{generator.id}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold text-ovk-400">
                          {formatOVK(generator.price_ovk)}
                        </div>
                        <div className="text-xs text-dark-muted">OVK</div>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 space-y-3">
                    {generator.description && (
                      <p className="text-xs text-dark-muted line-clamp-2">{generator.description}</p>
                    )}

                    <div className="flex items-center justify-center">
                      <div className="p-3 rounded-lg bg-yellow-500/10 flex-1 text-center">
                        <div className="flex items-center justify-center gap-1 text-yellow-400 mb-1">
                          <Zap className="w-4 h-4" />
                        </div>
                        <div className="text-xl font-bold text-yellow-400">
                          {formatPower(generator.power_output_watts)}
                        </div>
                        <div className="text-[10px] text-dark-muted">Выработка</div>
                      </div>
                    </div>

                    <Button
                      className="w-full"
                      onClick={() => handlePurchase(generator)}
                      disabled={!canAfford || isPurchasing || isCurrent}
                      isLoading={isPurchasing}
                      variant={canAfford && !isCurrent ? "primary" : "secondary"}
                    >
                      {isCurrent ? (
                        "Уже установлен"
                      ) : (
                        <>
                          <ShoppingCart className="w-4 h-4 mr-2" />
                          {canAfford
                            ? currentGeneratorData
                              ? "Заменить"
                              : "Купить и установить"
                            : "Недостаточно OVK"}
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
