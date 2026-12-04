"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useGame } from "@/context/GameContext";
import { formatOVK, formatOVKRate, formatPower } from "@/lib/utils";
import { getSlotUpgradeCost, getPowerUpgradeCost, getOvkPerHour, getPowerUpgradeAmount } from "@/lib/game/economy";
import { upgradeOfficeSlots, upgradeOfficePower } from "@/actions/miners";
import { Coins, Zap, Server, TrendingUp, Clock, Plus, ArrowUp, Activity, Gauge } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatsPanel() {
  const { profile, stats, isLoading, error, updateProfile } = useGame();
  const [isUpgradingSlots, setIsUpgradingSlots] = useState(false);
  const [isUpgradingPower, setIsUpgradingPower] = useState(false);

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-dark-border bg-gradient-to-b from-dark-card to-dark-bg p-6 animate-pulse">
        <div className="h-32 bg-dark-border/20 rounded-xl mb-4" />
        <div className="h-20 bg-dark-border/20 rounded-xl mb-4" />
        <div className="h-24 bg-dark-border/20 rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-dark-card p-6">
        <div className="text-center text-red-400">
          <p className="text-sm">{error}</p>
        </div>
      </div>
    );
  }

  if (!profile || !stats) {
    return (
      <div className="rounded-2xl border border-dark-border bg-dark-card p-6">
        <div className="text-center text-dark-muted">
          <p>Данные не загружены</p>
        </div>
      </div>
    );
  }

  const ovkPerHour = getOvkPerHour(stats.totalOvkPerMinute);
  const slotCost = getSlotUpgradeCost(profile.office_slots);
  const powerCost = getPowerUpgradeCost(profile.max_power_watts);
  const powerIncrease = getPowerUpgradeAmount();
  const canAffordSlot = profile.balance_ovk >= slotCost;
  const canAffordPower = profile.balance_ovk >= powerCost;
  const maxSlots = profile.office_slots >= 24;
  const maxPower = profile.max_power_watts >= 10000;
  const powerPercent = profile.max_power_watts > 0
    ? (stats.totalPowerWatts / profile.max_power_watts) * 100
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

  const handleUpgradePower = async () => {
    if (isUpgradingPower || !canAffordPower || maxPower) return;
    setIsUpgradingPower(true);
    try {
      const result = await upgradeOfficePower();
      if (result.success) {
        updateProfile({
          balance_ovk: result.newBalance,
          max_power_watts: result.newMaxPower,
        });
      } else {
        alert(result.message);
      }
    } catch (err) {
      console.error("Error upgrading power:", err);
    } finally {
      setIsUpgradingPower(false);
    }
  };

  return (
    <div className="rounded-2xl border border-dark-border bg-gradient-to-b from-dark-card to-dark-bg overflow-hidden lg:sticky lg:top-20">
      <div className="relative p-6 bg-gradient-to-br from-ovk-600/20 via-ovk-500/10 to-transparent border-b border-dark-border">
        <div className="absolute top-0 right-0 w-32 h-32 bg-ovk-500/10 rounded-full blur-3xl" />
        <div className="relative">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-10 h-10 rounded-xl bg-ovk-500/20 flex items-center justify-center">
              <Coins className="w-5 h-5 text-ovk-400" />
            </div>
            <span className="text-sm text-dark-muted font-medium">Баланс OVK</span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-4xl font-bold font-mono text-gradient-ovk">
              {formatOVK(profile.balance_ovk)}
            </span>
            <span className="text-lg text-dark-muted">OVK</span>
          </div>
          {stats.totalOvkPerMinute > 0 && (
            <div className="flex items-center gap-1 mt-2 text-sm text-ovk-400">
              <Activity className="w-3 h-3" />
              <span>+{formatOVKRate(stats.totalOvkPerMinute)} OVK/мин</span>
            </div>
          )}
        </div>
      </div>

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-blue-500/10 to-blue-600/5 border border-blue-500/20 p-4">
            <div className="absolute -top-4 -right-4 w-16 h-16 bg-blue-500/10 rounded-full blur-2xl" />
            <div className="relative">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp className="w-4 h-4 text-blue-400" />
                <span className="text-xs text-blue-300/70">Доход/мин</span>
              </div>
              <div className="text-xl font-bold text-blue-400 font-mono">
                {formatOVKRate(stats.totalOvkPerMinute)}
              </div>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-cyan-500/10 to-cyan-600/5 border border-cyan-500/20 p-4">
            <div className="absolute -top-4 -right-4 w-16 h-16 bg-cyan-500/10 rounded-full blur-2xl" />
            <div className="relative">
              <div className="flex items-center gap-2 mb-2">
                <Clock className="w-4 h-4 text-cyan-400" />
                <span className="text-xs text-cyan-300/70">Доход/час</span>
              </div>
              <div className="text-xl font-bold text-cyan-400 font-mono">
                {formatOVK(ovkPerHour)}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-gradient-to-br from-purple-500/10 to-purple-600/5 border border-purple-500/20 p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-purple-500/20 flex items-center justify-center">
                <Server className="w-4 h-4 text-purple-400" />
              </div>
              <div>
                <span className="text-sm font-medium text-purple-300">Слоты</span>
                <div className="text-xs text-purple-300/60">Места для майнеров</div>
              </div>
            </div>
            <div className="text-right">
              <span className="text-2xl font-bold text-purple-400 font-mono">
                {stats.usedSlots}
              </span>
              <span className="text-lg text-purple-400/50">/{profile.office_slots}</span>
            </div>
          </div>

          <div className="relative h-3 bg-dark-bg rounded-full overflow-hidden mb-3">
            <div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-purple-600 to-purple-400 rounded-full transition-all duration-500"
              style={{ width: `${slotsPercent}%` }}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
          </div>

          {!maxSlots ? (
            <Button
              size="sm"
              variant={canAffordSlot ? "primary" : "secondary"}
              className={cn(
                "w-full",
                canAffordSlot && "bg-gradient-to-r from-purple-600 to-purple-500 hover:from-purple-500 hover:to-purple-400"
              )}
              onClick={handleUpgradeSlots}
              isLoading={isUpgradingSlots}
              disabled={!canAffordSlot || isUpgradingSlots}
            >
              <Plus className="w-4 h-4 mr-1" />
              +1 слот • {formatOVK(slotCost)} OVK
            </Button>
          ) : (
            <div className="text-center py-2 text-xs text-purple-300/60 font-medium">
              ✓ Максимум слотов
            </div>
          )}
        </div>

        <div className="rounded-xl bg-gradient-to-br from-yellow-500/10 to-orange-600/5 border border-yellow-500/20 p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-yellow-500/20 flex items-center justify-center">
                <Zap className="w-4 h-4 text-yellow-400" />
              </div>
              <div>
                <span className="text-sm font-medium text-yellow-300">Мощность</span>
                <div className="text-xs text-yellow-300/60">Лимит энергии</div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Gauge className="w-4 h-4 text-yellow-400/60" />
              <span className="text-sm font-bold text-yellow-400">
                {powerPercent.toFixed(0)}%
              </span>
            </div>
          </div>

          <div className="text-center mb-3">
            <span className="text-lg font-bold text-yellow-400 font-mono">
              {formatPower(stats.totalPowerWatts)}
            </span>
            <span className="text-yellow-400/50"> / {formatPower(profile.max_power_watts)}</span>
          </div>

          <div className="relative h-4 bg-dark-bg rounded-full overflow-hidden mb-3">
            <div
              className={cn(
                "absolute inset-y-0 left-0 rounded-full transition-all duration-500",
                powerPercent > 90
                  ? "bg-gradient-to-r from-red-600 to-red-400"
                  : powerPercent > 70
                  ? "bg-gradient-to-r from-yellow-600 to-yellow-400"
                  : "bg-gradient-to-r from-green-600 to-green-400"
              )}
              style={{ width: `${Math.min(powerPercent, 100)}%` }}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
            {powerPercent > 10 && (
              <div
                className="absolute inset-y-0 flex items-center text-[10px] font-bold text-white/80 pl-2"
                style={{ width: `${Math.min(powerPercent, 100)}%` }}
              >
                {formatPower(stats.totalPowerWatts)}
              </div>
            )}
          </div>

          {!maxPower ? (
            <Button
              size="sm"
              variant={canAffordPower ? "primary" : "secondary"}
              className={cn(
                "w-full",
                canAffordPower && "bg-gradient-to-r from-yellow-600 to-orange-500 hover:from-yellow-500 hover:to-orange-400"
              )}
              onClick={handleUpgradePower}
              isLoading={isUpgradingPower}
              disabled={!canAffordPower || isUpgradingPower}
            >
              <ArrowUp className="w-4 h-4 mr-1" />
              +{formatPower(powerIncrease)} • {formatOVK(powerCost)} OVK
            </Button>
          ) : (
            <div className="text-center py-2 text-xs text-yellow-300/60 font-medium">
              ✓ Максимум мощности
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
