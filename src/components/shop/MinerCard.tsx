"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { purchaseMiner } from "@/actions/miners";
import { useGame } from "@/context/GameContext";
import { MinerVisual } from "@/components/miners/MinerVisual";
import {
  formatOVK,
  formatOVKRate,
  formatPower,
  formatDuration,
  calculateROI,
  getTierColor,
  getTierBgColor,
} from "@/lib/utils";
import type { Miner } from "@/types/game";
import { TrendingUp, Zap, Clock, ShoppingCart } from "lucide-react";
import { cn } from "@/lib/utils";

interface MinerCardProps {
  miner: Miner;
  canAfford: boolean;
}

export function MinerCard({ miner, canAfford }: MinerCardProps) {
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const { updateBalance, addUserMiner } = useGame();

  const roi = calculateROI(miner.price_ovk, miner.ovk_per_minute);

  const handlePurchase = async () => {
    if (isPurchasing || !canAfford) return;

    setIsPurchasing(true);
    try {
      const result = await purchaseMiner(miner.id);
      if (result.success && result.newBalance !== undefined) {
        updateBalance(result.newBalance);
        if (result.userMiner) {
          addUserMiner({ ...result.userMiner, miner });
        }
      } else {
        alert(result.message);
      }
    } catch (err) {
      console.error("Error purchasing miner:", err);
      alert("Ошибка покупки");
    } finally {
      setIsPurchasing(false);
    }
  };

  return (
    <div
      className={cn(
        "rounded-xl border border-dark-border overflow-hidden",
        "bg-dark-card transition-all duration-300",
        "hover:border-dark-border/80",
        canAfford && "hover:glow-ovk hover:scale-[1.02]",
        !canAfford && "opacity-70"
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className={cn("px-4 py-3 relative", getTierBgColor(miner.tier))}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={cn(
              "rounded-lg bg-dark-bg/50 p-1 transition-all duration-300",
              isHovered && "bg-dark-bg/70"
            )}>
              <MinerVisual
                minerId={miner.id}
                tier={miner.tier}
                isActive={isHovered}
                size="sm"
              />
            </div>
            <div>
              <div className="font-semibold text-sm">{miner.name}</div>
              <div className={cn("text-xs font-medium", getTierColor(miner.tier))}>
                Tier {miner.tier} · #{miner.id}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg font-bold text-ovk-400">
              {formatOVK(miner.price_ovk)}
            </div>
            <div className="text-xs text-dark-muted">OVK</div>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-3">
        {miner.description && (
          <p className="text-xs text-dark-muted line-clamp-2">{miner.description}</p>
        )}

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2 rounded-lg bg-ovk-500/10">
            <div className="flex items-center justify-center gap-1 text-ovk-400 mb-1">
              <TrendingUp className="w-3 h-3" />
            </div>
            <div className="text-sm font-semibold text-ovk-400">
              {formatOVKRate(miner.ovk_per_minute)}
            </div>
            <div className="text-[10px] text-dark-muted">OVK/мин</div>
          </div>

          <div className="p-2 rounded-lg bg-yellow-500/10">
            <div className="flex items-center justify-center gap-1 text-yellow-400 mb-1">
              <Zap className="w-3 h-3" />
            </div>
            <div className="text-sm font-semibold text-yellow-400">
              {formatPower(miner.power_watts)}
            </div>
            <div className="text-[10px] text-dark-muted">Мощность</div>
          </div>

          <div className="p-2 rounded-lg bg-blue-500/10">
            <div className="flex items-center justify-center gap-1 text-blue-400 mb-1">
              <Clock className="w-3 h-3" />
            </div>
            <div className="text-sm font-semibold text-blue-400">
              {formatDuration(roi)}
            </div>
            <div className="text-[10px] text-dark-muted">ROI</div>
          </div>
        </div>

        <Button
          className="w-full"
          onClick={handlePurchase}
          disabled={!canAfford || isPurchasing}
          isLoading={isPurchasing}
          variant={canAfford ? "primary" : "secondary"}
        >
          <ShoppingCart className="w-4 h-4 mr-2" />
          {canAfford ? "Купить" : "Недостаточно OVK"}
        </Button>
      </div>
    </div>
  );
}
