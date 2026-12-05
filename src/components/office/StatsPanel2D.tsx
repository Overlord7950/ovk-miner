"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useGame } from "@/context/GameContext";
import { formatOVK, formatOVKRate, formatPower } from "@/lib/utils";
import { getSlotUpgradeCost, getOvkPerHour } from "@/lib/game/economy";
import { upgradeOfficeSlots } from "@/actions/miners";
import { Coins, Zap, Server, TrendingUp, Clock, Plus, Activity, Gauge, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatsPanel2D() {
  const { profile, stats, isLoading, error, updateProfile } = useGame();
  const [isUpgradingSlots, setIsUpgradingSlots] = useState(false);

  if (isLoading) {
    return (
      <div className="stats-panel-2d animate-pulse">
        <div className="h-28 bg-dark-border/20" />
        <div className="p-4 space-y-3">
          <div className="h-20 bg-dark-border/20 rounded-xl" />
          <div className="h-20 bg-dark-border/20 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !profile || !stats) {
    return null;
  }

  const ovkPerHour = getOvkPerHour(stats.effectiveOvkPerMinute);
  const slotCost = getSlotUpgradeCost(profile.office_slots);
  const canAffordSlot = profile.balance_ovk >= slotCost;
  const maxSlots = profile.office_slots >= 24;
  const powerPercent = stats.availablePowerWatts > 0
    ? (stats.totalPowerWatts / stats.availablePowerWatts) * 100
    : 0;
  const slotsPercent = profile.office_slots > 0
    ? (stats.usedSlots / profile.office_slots) * 100
    : 0;

  const handleUpgradeSlots = async () => {
    if (isUpgradingSlots || !canAffordSlot || maxSlots) return;
    setIsUpgradingSlots(true);
    try {
      const result = await upgradeOfficeSlots();
      if (result.success) {
        updateProfile({
          balance_ovk: result.newBalance,
          office_slots: result.newSlots,
        });
      } else {
        alert(result.message);
      }
    } catch (err) {
      console.error("Error upgrading slots:", err);
    } finally {
      setIsUpgradingSlots(false);
    }
  };

  return (
    <div className="stats-panel-2d lg:sticky lg:top-20">
      <div className="stats-panel-2d-balance">
        <div className="absolute top-0 right-0 w-24 h-24 bg-ovk-500/10 rounded-full blur-3xl" />
        <div className="relative">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 md:w-10 md:h-10 rounded-xl bg-ovk-500/20 flex items-center justify-center">
              <Coins className="w-4 h-4 md:w-5 md:h-5 text-ovk-400" />
            </div>
            <span className="text-xs md:text-sm text-dark-muted font-medium">Баланс OVK</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl md:text-3xl font-bold font-mono text-gradient-ovk">
              {formatOVK(profile.balance_ovk)}
            </span>
            <span className="text-sm md:text-base text-dark-muted">OVK</span>
          </div>
          {stats.effectiveOvkPerMinute > 0 && (
            <div className="flex items-center gap-1 mt-1 text-xs md:text-sm text-ovk-400">
              <Activity className="w-3 h-3" />
              <span>+{formatOVKRate(stats.effectiveOvkPerMinute)} OVK/мин</span>
              {stats.isPowerDeficit && (
                <span className="text-red-400 text-xs ml-1">(50%)</span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="stats-panel-2d-section">
        {stats.isPowerDeficit && (
          <div className="p-2 md:p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center gap-2 md:gap-3">
            <AlertTriangle className="w-4 h-4 md:w-5 md:h-5 text-red-400 flex-shrink-0" />
            <div>
              <div className="text-xs md:text-sm font-medium text-red-400">Недостаток мощности</div>
              <div className="text-[10px] md:text-xs text-red-300/70">Добыча снижена на 50%</div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div className="stats-panel-2d-card bg-gradient-to-br from-blue-500/10 to-blue-600/5 border-blue-500/20">
            <div className="flex items-center gap-1 mb-1">
              <TrendingUp className="w-3 h-3 text-blue-400" />
              <span className="text-[10px] md:text-xs text-blue-300/70">Доход/мин</span>
            </div>
            <div className="text-base md:text-lg font-bold text-blue-400 font-mono">
              {formatOVKRate(stats.effectiveOvkPerMinute)}
            </div>
          </div>

          <div className="stats-panel-2d-card bg-gradient-to-br from-cyan-500/10 to-cyan-600/5 border-cyan-500/20">
            <div className="flex items-center gap-1 mb-1">
              <Clock className="w-3 h-3 text-cyan-400" />
              <span className="text-[10px] md:text-xs text-cyan-300/70">Доход/час</span>
            </div>
            <div className="text-base md:text-lg font-bold text-cyan-400 font-mono">
              {formatOVK(ovkPerHour)}
            </div>
          </div>
        </div>

        <div className="stats-panel-2d-card bg-gradient-to-br from-purple-500/10 to-purple-600/5 border-purple-500/20">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 md:w-8 md:h-8 rounded-lg bg-purple-500/20 flex items-center justify-center">
                <Server className="w-3 h-3 md:w-4 md:h-4 text-purple-400" />
              </div>
              <div>
                <span className="text-xs md:text-sm font-medium text-purple-300">Слоты</span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-lg md:text-xl font-bold text-purple-400 font-mono">
                {stats.usedSlots}
              </span>
              <span className="text-sm md:text-base text-purple-400/50">/{profile.office_slots}</span>
            </div>
          </div>

          <div className="relative h-2 bg-dark-bg rounded-full overflow-hidden mb-2">
            <div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-purple-600 to-purple-400 rounded-full transition-all duration-500"
              style={{ width: `${slotsPercent}%` }}
            />
          </div>

          {!maxSlots ? (
            <Button
              size="sm"
              variant={canAffordSlot ? "primary" : "secondary"}
              className={cn(
                "w-full text-xs",
                canAffordSlot && "bg-gradient-to-r from-purple-600 to-purple-500 hover:from-purple-500 hover:to-purple-400"
              )}
              onClick={handleUpgradeSlots}
              isLoading={isUpgradingSlots}
              disabled={!canAffordSlot || isUpgradingSlots}
            >
              <Plus className="w-3 h-3 mr-1" />
              +1 слот • {formatOVK(slotCost)} OVK
            </Button>
          ) : (
            <div className="text-center py-1 text-[10px] md:text-xs text-purple-300/60 font-medium">
              ✓ Максимум слотов
            </div>
          )}
        </div>

        <div className="stats-panel-2d-card bg-gradient-to-br from-yellow-500/10 to-orange-600/5 border-yellow-500/20">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 md:w-8 md:h-8 rounded-lg bg-yellow-500/20 flex items-center justify-center">
                <Zap className="w-3 h-3 md:w-4 md:h-4 text-yellow-400" />
              </div>
              <div>
                <span className="text-xs md:text-sm font-medium text-yellow-300">Мощность</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Gauge className="w-3 h-3 text-yellow-400/60" />
              <span className={cn(
                "text-xs md:text-sm font-bold",
                stats.isPowerDeficit ? "text-red-400" : "text-yellow-400"
              )}>
                {powerPercent.toFixed(0)}%
              </span>
            </div>
          </div>

          <div className="text-center mb-2">
            <span className={cn(
              "text-sm md:text-base font-bold font-mono",
              stats.isPowerDeficit ? "text-red-400" : "text-yellow-400"
            )}>
              {formatPower(stats.totalPowerWatts)}
            </span>
            <span className="text-yellow-400/50"> / {formatPower(stats.availablePowerWatts)}</span>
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
          </div>
        </div>
      </div>
    </div>
  );
}
