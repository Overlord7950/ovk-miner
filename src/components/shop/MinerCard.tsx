"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { purchaseMiner } from "@/actions/miners";
import { useGame } from "@/context/GameContext";
import { MinerVisual } from "@/components/miners/MinerVisual";
import { useSfx } from "@/hooks/useSfx";
import {
  formatOVK,
  formatOVKRate,
  formatPower,
  formatDuration,
  calculateROI,
  getTierColor,
} from "@/lib/utils";
import type { Miner } from "@/types/game";
import { TrendingUp, Zap, Clock, ShoppingCart } from "lucide-react";
import { cn } from "@/lib/utils";

interface MinerCardProps {
  miner: Miner;
  canAfford: boolean;
  ownedCount?: number;
}

export function MinerCard({ miner, canAfford, ownedCount = 0 }: MinerCardProps) {
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const { runBalanceOp, addUserMiner } = useGame();
  const sfx = useSfx();

  const roi = calculateROI(miner.price_ovk, miner.ovk_per_minute);

  const handlePurchase = async () => {
    if (isPurchasing || !canAfford) return;

    setIsPurchasing(true);
    try {
      const result = await runBalanceOp(() => purchaseMiner(miner.id));
      if (result.success) {
        sfx("buy");
        if ("userMiner" in result && result.userMiner) {
          addUserMiner({ ...result.userMiner, miner });
        }
      } else {
        sfx("error");
        alert(result.message);
      }
    } catch (err) {
      console.error("Error purchasing miner:", err);
      sfx("error");
      alert("Ошибка покупки");
    } finally {
      setIsPurchasing(false);
    }
  };

  return (
    <div
      className={cn(
        "shop-card-2d group",
        canAfford && "hover:scale-[1.02]",
        !canAfford && "opacity-60"
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="shop-card-2d-header shop-card-stage" data-tier={miner.tier}>
        <div className="shop-card-stage-grid" />
        <div className="shop-card-stage-plinth" />

        <div className={cn(
          "shop-card-2d-tier-badge",
          getTierColor(miner.tier)
        )}>
          T{miner.tier} · #{miner.id}
        </div>
        {ownedCount > 0 && (
          <div className={cn("shop-card-owned", ownedCount % 3 === 2 && "shop-card-owned-hot")} title="Копий у вас · для слияния нужно 3">
            {ownedCount % 3}/3{ownedCount >= 3 ? ` ·${ownedCount}` : ""}
          </div>
        )}

        <div className={cn("shop-card-stage-miner", isHovered && "shop-card-stage-miner-up")}>
          <MinerVisual
            minerId={miner.id}
            tier={miner.tier}
            imageUrl={miner.image_url}
            rarity={miner.rarity}
            isActive
            size="lg"
          />
        </div>

        {canAfford && (
          <div className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-ovk-500/90 text-white text-xs font-bold opacity-0 group-hover:opacity-100 transition-opacity">
            Доступен!
          </div>
        )}
      </div>

      <div className="shop-card-2d-body">
        <div className="flex items-center justify-between">
          <h3 className="shop-card-2d-name">{miner.name}</h3>
          <div className="text-right">
            <div className="text-lg font-bold text-ovk-400 font-mono">
              {formatOVK(miner.price_ovk)}
            </div>
            <div className="text-[10px] text-dark-muted">OVK</div>
          </div>
        </div>

        {miner.description && (
          <p className="text-xs text-dark-muted line-clamp-2">{miner.description}</p>
        )}

        <div className="shop-card-2d-stats">
          <div className="shop-card-2d-stat">
            <TrendingUp className="w-4 h-4 text-ovk-400" />
            <div>
              <div className="text-sm font-bold text-ovk-400 font-mono">
                {formatOVKRate(miner.ovk_per_minute)}
              </div>
              <div className="text-[9px] text-dark-muted">OVK/мин</div>
            </div>
          </div>

          <div className="shop-card-2d-stat">
            <Zap className="w-4 h-4 text-yellow-400" />
            <div>
              <div className="text-sm font-bold text-yellow-400 font-mono">
                {formatPower(miner.power_watts)}
              </div>
              <div className="text-[9px] text-dark-muted">Мощность</div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-dark-muted">
          <div className="flex items-center gap-1">
            <Clock className="w-3 h-3 text-blue-400" />
            <span>ROI: {formatDuration(roi)}</span>
          </div>
        </div>

        <div className="shop-card-2d-price">
          <Button
            className={cn(
              "w-full",
              canAfford && "bg-gradient-to-r from-ovk-600 to-ovk-500 hover:from-ovk-500 hover:to-ovk-400"
            )}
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
    </div>
  );
}
