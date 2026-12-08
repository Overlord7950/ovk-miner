"use client";

import { useGame } from "@/context/GameContext";
import { formatOVK, formatOVKRate, formatPower } from "@/lib/utils";
import { getOvkPerHour } from "@/lib/game/economy";
import { getLevelInfo } from "@/lib/game/progression";
import { useBlockTimer, BLOCK_SECONDS } from "@/hooks/useBlockTimer";
import Link from "next/link";
import { Zap, TrendingUp, Clock, Activity, AlertTriangle, Cpu, Sparkles, Box, Save, Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function StatsPanel2D({ className }: { className?: string }) {
  const { profile, stats, isLoading, error, lastSavedAt } = useGame();
  const { progress: blockProgress, secondsLeft } = useBlockTimer();

  if (isLoading) {
    return (
      <div className={cn("px-panel sp animate-pulse", className)}>
        <div className="h-16 bg-px-panel-2" />
        <div className="p-2 space-y-2">
          <div className="h-10 bg-px-panel-2" />
          <div className="h-10 bg-px-panel-2" />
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

  const powerColor = powerPercent > 100
    ? "var(--px-red)"
    : powerPercent > 80
    ? "var(--px-yellow)"
    : "var(--px-green)";

  const offMiners = stats.usedSlots - stats.poweredMinerIds.size;
  const blockReward = stats.effectiveOvkPerMinute * (BLOCK_SECONDS / 60);
  const level = getLevelInfo(Number(profile.exp ?? 0));
  const shownLevel = Math.max(level.level, Number(profile.player_level ?? 1));

  return (
    <div className={cn("px-panel sp", className)}>
      <div className="sp-balance">
        <div className="sp-row">
          <span className="px-coin px-coin-sm" aria-hidden />
          <span className="sp-label">Баланс OVK</span>
        </div>
        <div className="sp-balance-value" title={`${formatOVK(profile.balance_ovk)} OVK`}>
          {formatOVK(profile.balance_ovk)}
        </div>
        {stats.effectiveOvkPerMinute > 0 && (
          <div className="sp-row sp-rate">
            <Activity className="w-2.5 h-2.5 flex-shrink-0" />
            <span>+{formatOVKRate(stats.effectiveOvkPerMinute)}/мин</span>
            {stats.incomeMultiplier > 1 && <span className="text-px-yellow">×{stats.incomeMultiplier.toFixed(2)}</span>}
          </div>
        )}
        <Link
          href="/missions"
          className="sp-level"
          title={level.isMax ? "Максимальный уровень" : `Награда за ${level.level + 1} ур.: ${level.nextReward} OVK`}
        >
          <span className="sp-row sp-between">
            <span className="sp-row">
              <Star className="w-3 h-3 text-px-yellow flex-shrink-0" />
              <span className="sp-label !text-px-text">Ур. {shownLevel}</span>
            </span>
            <span className="sp-label">{level.isMax ? "MAX" : `${level.intoLevel}/${level.needed} EXP`}</span>
          </span>
          <span className="sp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level.progress * 100)}>
            <span style={{ width: `${level.progress * 100}%`, background: "var(--px-purple)" }} />
          </span>
        </Link>
        {lastSavedAt && (
          <div className="sp-row sp-label sp-saved" title="Автосохранение каждые 30 секунд">
            <Save className="w-2.5 h-2.5 flex-shrink-0" />
            <span>
              {new Date(lastSavedAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          </div>
        )}
      </div>

      <div className="sp-body">
        {stats.isPowerDeficit && (
          <div className="sp-alert" role="alert">
            <AlertTriangle className="w-3 h-3 text-px-red flex-shrink-0" />
            <span>
              Недостаток мощности: {offMiners} майн. на −50%. Купите или улучшите генератор.
            </span>
          </div>
        )}

        <div className="sp-stat">
          <div className="sp-row sp-between">
            <span className="sp-row">
              <span className="sp-icon" style={{ "--px-icon": "var(--px-green-dk)" } as React.CSSProperties}>
                <Box className="w-2.5 h-2.5" />
              </span>
              <span className="sp-label">След. блок</span>
            </span>
            <span className="sp-value" style={{ "--px-value": "var(--px-green)" } as React.CSSProperties}>
              {secondsLeft}с
            </span>
          </div>
          <span className="sp-bar">
            <span style={{ width: `${blockProgress * 100}%`, background: "var(--px-green)" }} />
          </span>
          <div className="sp-note">
            +<span className="text-px-yellow">{formatOVKRate(blockReward)}</span> OVK
          </div>
        </div>

        {stats.decorPercent > 0 && (
          <div className="sp-stat sp-row sp-center sp-decor">
            <Sparkles className="w-2.5 h-2.5 flex-shrink-0" />
            Декор +{stats.decorPercent.toFixed(1)}%
          </div>
        )}

        <div className="sp-stat">
          <div className="sp-row">
            <span className="sp-icon" style={{ "--px-icon": "var(--px-cyan-dk)" } as React.CSSProperties}>
              <Cpu className="w-2.5 h-2.5" />
            </span>
            <span className="sp-label">Мощность</span>
          </div>
          <div className="sp-pair">
            <div className="min-w-0">
              <div className="sp-row sp-label">
                <TrendingUp className="w-2.5 h-2.5 flex-shrink-0" /> мин
              </div>
              <div className="sp-value" style={{ "--px-value": "var(--px-cyan)" } as React.CSSProperties}>
                {formatOVKRate(stats.effectiveOvkPerMinute)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="sp-row sp-label">
                <Clock className="w-2.5 h-2.5 flex-shrink-0" /> час
              </div>
              <div className="sp-value" style={{ "--px-value": "var(--px-cyan)" } as React.CSSProperties}>
                {formatOVK(ovkPerHour)}
              </div>
            </div>
          </div>
        </div>

        <div className="sp-stat">
          <div className="sp-row sp-between">
            <span className="sp-row">
              <span className="sp-icon" style={{ "--px-icon": "var(--px-yellow-dk)" } as React.CSSProperties}>
                <Zap className="w-2.5 h-2.5" />
              </span>
              <span className="sp-label">Энергия</span>
            </span>
            <span
              className="sp-value"
              style={{ "--px-value": stats.isPowerDeficit ? "var(--px-red)" : "var(--px-yellow)" } as React.CSSProperties}
            >
              {powerPercent.toFixed(0)}%
            </span>
          </div>
          <span className="sp-bar">
            <span style={{ width: `${Math.min(powerPercent, 100)}%`, background: powerColor }} />
          </span>
          <div className="sp-note">
            <span className={cn(stats.isPowerDeficit ? "text-px-red" : "text-px-yellow")}>
              {formatPower(stats.totalPowerWatts)}
            </span>
            <span className="text-dark-muted"> / {formatPower(stats.availablePowerWatts)}</span>
          </div>
          {stats.isPowerDeficit && (
            <div className="sp-note text-dark-muted">
              Запитано {stats.poweredMinerIds.size}/{stats.usedSlots} ({formatPower(stats.poweredPowerWatts)})
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
