"use client";

import { useGame } from "@/context/GameContext";
import { formatOVK, formatOVKRate, formatPower } from "@/lib/utils";
import { getOvkPerHour } from "@/lib/game/economy";
import { useBlockTimer, BLOCK_SECONDS } from "@/hooks/useBlockTimer";
import { Zap, TrendingUp, Clock, Activity, AlertTriangle, Cpu, Sparkles, Box, Save } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatsPanel2D() {
  const { profile, stats, isLoading, error, lastSavedAt } = useGame();
  const { progress: blockProgress, secondsLeft } = useBlockTimer();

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
  const powerPercent = stats.availablePowerWatts > 0
    ? (stats.totalPowerWatts / stats.availablePowerWatts) * 100
    : 0;

  // Цвет шкалы энергии: зелёный → жёлтый (>80%) → красный (дефицит)
  const powerColor = powerPercent > 100
    ? "var(--px-red)"
    : powerPercent > 80
    ? "var(--px-yellow)"
    : "var(--px-green)";

  const offMiners = stats.usedSlots - stats.poweredMinerIds.size;
  const blockReward = stats.effectiveOvkPerMinute * (BLOCK_SECONDS / 60);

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

        {stats.decorPercent > 0 && (
          <div className="px-stat flex items-center justify-center gap-1 font-pixel text-[8px] text-px-purple">
            <Sparkles className="w-3 h-3" />
            Декор: +{stats.decorPercent.toFixed(1)}%
          </div>
        )}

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
