"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { useGame } from "@/context/GameContext";
import { formatOVK, formatOVKRate, formatPower } from "@/lib/utils";
import { getSlotUpgradeCost, getOvkPerHour, MAX_BOOST_PERCENT } from "@/lib/game/economy";
import { getNextBoostExpiry, formatCountdown } from "@/lib/game/arcade";
import { upgradeOfficeSlots } from "@/actions/miners";
import { useBlockTimer, BLOCK_SECONDS } from "@/hooks/useBlockTimer";
import { useSfx } from "@/hooks/useSfx";
import { Zap, Server, TrendingUp, Clock, Plus, Activity, AlertTriangle, Cpu, Gamepad2, Sparkles, Box, Save } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatsPanel2D() {
  const { profile, stats, isLoading, error, updateProfile, boosts, lastSavedAt } = useGame();
  const [isUpgradingSlots, setIsUpgradingSlots] = useState(false);
  const { progress: blockProgress, secondsLeft } = useBlockTimer();
  const sfx = useSfx();

  if (isLoading) {
    return (
      <div className="px-panel animate-pulse">
        <div className="h-24 bg-px-panel-2" />
        <div className="p-3 space-y-3">
          <div className="h-16 bg-px-panel-2" />
          <div className="h-16 bg-px-panel-2" />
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

  // Цвет шкалы энергии: зелёный → жёлтый (>80%) → красный (дефицит)
  const powerColor = powerPercent > 100
    ? "var(--px-red)"
    : powerPercent > 80
    ? "var(--px-yellow)"
    : "var(--px-green)";

  const offMiners = stats.usedSlots - stats.poweredMinerIds.size;
  const nextBoostExpiry = getNextBoostExpiry(boosts);
  const blockReward = stats.effectiveOvkPerMinute * (BLOCK_SECONDS / 60);

  const handleUpgradeSlots = async () => {
    if (isUpgradingSlots || !canAffordSlot || maxSlots) return;
    setIsUpgradingSlots(true);
    try {
      const result = await upgradeOfficeSlots();
      if (result.success) {
        sfx("buy");
        updateProfile({
          balance_ovk: result.newBalance,
          office_slots: result.newSlots,
        });
      } else {
        sfx("error");
        alert(result.message);
      }
    } catch (err) {
      console.error("Error upgrading slots:", err);
    } finally {
      setIsUpgradingSlots(false);
    }
  };

  return (
    <div className="px-panel lg:sticky lg:top-20">
      {/* Баланс */}
      <div className="px-balance">
        <div className="flex items-center gap-2 mb-2">
          <span className="px-coin" aria-hidden />
          <span className="px-label">Баланс OVK</span>
        </div>
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="px-balance-value">{formatOVK(profile.balance_ovk)}</span>
          <span className="px-label">OVK</span>
        </div>
        {stats.effectiveOvkPerMinute > 0 && (
          <div className="flex items-center gap-1 mt-2 font-pixel text-[8px] text-px-green">
            <Activity className="w-3 h-3" />
            <span>+{formatOVKRate(stats.effectiveOvkPerMinute)}/мин</span>
            {stats.incomeMultiplier > 1 && (
              <span className="text-px-yellow ml-1">×{stats.incomeMultiplier.toFixed(2)}</span>
            )}
          </div>
        )}
        {lastSavedAt && (
          <div className="flex items-center gap-1 mt-1 px-label" title="Автосохранение каждые 30 секунд">
            <Save className="w-3 h-3" />
            <span>
              Сохранено {new Date(lastSavedAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          </div>
        )}
      </div>

      <div className="p-3 space-y-3">
        {stats.isPowerDeficit && (
          <div className="px-alert">
            <AlertTriangle className="w-4 h-4 text-px-red flex-shrink-0" />
            <div>
              <div className="font-pixel text-[8px] text-px-red uppercase leading-relaxed">
                Недостаток мощности
              </div>
              <div className="text-[10px] md:text-xs text-red-200/80">
                {offMiners} майнер(ов) отключено. Купите или улучшите генератор.
              </div>
            </div>
          </div>
        )}

        {/* Следующий блок сети */}
        <div className="px-stat">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="px-icon" style={{ "--px-icon": "var(--px-green-dk)" } as React.CSSProperties}>
                <Box className="w-4 h-4" />
              </span>
              <span className="px-label">Следующий блок</span>
            </div>
            <span className="px-value" style={{ "--px-value": "var(--px-green)" } as React.CSSProperties}>
              {secondsLeft}с
            </span>
          </div>
          <div className="px-bar">
            <div
              className="px-bar-fill"
              style={{ width: `${blockProgress * 100}%`, "--bar-color": "var(--px-green)", transition: "none" } as React.CSSProperties}
            />
          </div>
          <div className="mt-2 text-center font-pixel text-[8px] text-dark-muted">
            Награда: <span className="text-px-yellow">+{formatOVKRate(blockReward)} OVK</span>
          </div>
        </div>

        {/* Буст аркады */}
        <div className="px-stat">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="px-icon" style={{ "--px-icon": "var(--px-yellow-dk)" } as React.CSSProperties}>
                <Gamepad2 className="w-4 h-4" />
              </span>
              <span className="px-label">Буст аркады</span>
            </div>
            <span
              className="px-value"
              style={{ "--px-value": stats.boostPercent > 0 ? "var(--px-yellow)" : "var(--px-muted)" } as React.CSSProperties}
            >
              +{stats.boostPercent.toFixed(2)}%
            </span>
          </div>
          <div className="px-bar mb-2">
            <div
              className="px-bar-fill"
              style={{ width: `${(stats.boostPercent / MAX_BOOST_PERCENT) * 100}%`, "--bar-color": "var(--px-yellow)" } as React.CSSProperties}
            />
          </div>
          {nextBoostExpiry !== null ? (
            <div className="text-center font-pixel text-[8px] text-dark-muted mb-2">
              Истекает через <span className="text-px-yellow">{formatCountdown(nextBoostExpiry)}</span>
            </div>
          ) : (
            <div className="text-center text-[10px] text-dark-muted mb-2">
              Играйте в мини-игры, чтобы поднять мощность на 24 ч
            </div>
          )}
          <Link href="/arcade" className="px-btn px-btn-gold px-btn-sm w-full" onClick={() => sfx("click")}>
            <Gamepad2 className="w-3 h-3" />
            В аркаду
          </Link>
          {stats.decorPercent > 0 && (
            <div className="flex items-center justify-center gap-1 mt-2 font-pixel text-[8px] text-px-purple">
              <Sparkles className="w-3 h-3" />
              Декор: +{stats.decorPercent.toFixed(1)}%
            </div>
          )}
        </div>

        {/* Мощность игрока (аналог Player Power / hashrate) */}
        <div className="px-stat">
          <div className="flex items-center gap-2 mb-2">
            <span className="px-icon" style={{ "--px-icon": "var(--px-cyan-dk)" } as React.CSSProperties}>
              <Cpu className="w-4 h-4" />
            </span>
            <span className="px-label">Мощность майнинга</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="flex items-center gap-1 px-label mb-1">
                <TrendingUp className="w-3 h-3" /> мин
              </div>
              <div className="px-value" style={{ "--px-value": "var(--px-cyan)" } as React.CSSProperties}>
                {formatOVKRate(stats.effectiveOvkPerMinute)}
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1 px-label mb-1">
                <Clock className="w-3 h-3" /> час
              </div>
              <div className="px-value" style={{ "--px-value": "var(--px-cyan)" } as React.CSSProperties}>
                {formatOVK(ovkPerHour)}
              </div>
            </div>
          </div>
        </div>

        {/* Слоты */}
        <div className="px-stat">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="px-icon" style={{ "--px-icon": "var(--px-purple)" } as React.CSSProperties}>
                <Server className="w-4 h-4" />
              </span>
              <span className="px-label">Слоты</span>
            </div>
            <span className="px-value" style={{ "--px-value": "var(--px-purple)" } as React.CSSProperties}>
              {stats.usedSlots}/{profile.office_slots}
            </span>
          </div>

          <div className="px-bar mb-3">
            <div
              className="px-bar-fill"
              style={{ width: `${slotsPercent}%`, "--bar-color": "var(--px-purple)" } as React.CSSProperties}
            />
          </div>

          {!maxSlots ? (
            <Button
              size="sm"
              variant={canAffordSlot ? "purple" : "secondary"}
              className="w-full"
              onClick={handleUpgradeSlots}
              isLoading={isUpgradingSlots}
              disabled={!canAffordSlot || isUpgradingSlots}
            >
              <Plus className="w-3 h-3" />
              +1 слот • {formatOVK(slotCost)}
            </Button>
          ) : (
            <div className="text-center py-1 px-label" style={{ color: "var(--px-purple)" }}>
              ✓ Максимум слотов
            </div>
          )}
        </div>

        {/* Энергия */}
        <div className="px-stat">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="px-icon" style={{ "--px-icon": "var(--px-yellow-dk)" } as React.CSSProperties}>
                <Zap className="w-4 h-4" />
              </span>
              <span className="px-label">Энергия</span>
            </div>
            <span
              className="px-value"
              style={{ "--px-value": stats.isPowerDeficit ? "var(--px-red)" : "var(--px-yellow)" } as React.CSSProperties}
            >
              {powerPercent.toFixed(0)}%
            </span>
          </div>

          <div className="px-bar px-bar-lg mb-2">
            <div
              className="px-bar-fill"
              style={{ width: `${Math.min(powerPercent, 100)}%`, "--bar-color": powerColor } as React.CSSProperties}
            />
          </div>

          <div className="text-center font-pixel text-[8px] md:text-[9px]">
            <span className={cn(stats.isPowerDeficit ? "text-px-red" : "text-px-yellow")}>
              {formatPower(stats.totalPowerWatts)}
            </span>
            <span className="text-dark-muted"> / {formatPower(stats.availablePowerWatts)}</span>
          </div>
          {stats.isPowerDeficit && (
            <div className="text-center font-pixel text-[7px] text-dark-muted mt-1">
              Запитано: {stats.poweredMinerIds.size}/{stats.usedSlots} ({formatPower(stats.poweredPowerWatts)})
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
