"use client";

import { Rocket, Zap, Coins, Thermometer } from "lucide-react";
import type { IBufferView, OfficeStats } from "@/types/game";
import { cn, formatOVKRate, formatPower } from "@/lib/utils";
import { BOOST_DURATION_MS, BOOST_PERCENT } from "@/lib/game/buffer";
import { getHeatState, POOL_MODE_INFO, type IOfficeSystems } from "@/lib/game/systems";

interface OfficeHudProps {
  stats: OfficeStats;
  buffer: IBufferView;
  now: number;
  isBoosting: boolean;
  onBoost: () => void;
  onClaim: () => void;
  isClaiming: boolean;
  systems: IOfficeSystems;
  onHeat: () => void;
}

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function segments(fill: number, count = 10): boolean[] {
  const lit = Math.round(Math.min(1, Math.max(0, fill)) * count);
  return Array.from({ length: count }, (_, i) => i < lit);
}

export function OfficeHud({ stats, buffer, now, isBoosting, onBoost, onClaim, isClaiming, systems, onHeat }: OfficeHudProps) {
  const heat = getHeatState(systems.temp);
  const heatTone = heat === "critical" ? "bad" : heat === "hot" ? "bad" : heat === "warm" ? "warn" : "ok";
  const heatFill = Math.min(1, Math.max(0, (systems.temp - 20) / 80));
  const load = stats.availablePowerWatts > 0 ? stats.totalPowerWatts / stats.availablePowerWatts : stats.totalPowerWatts > 0 ? 1 : 0;
  const loadPct = Math.round(load * 100);
  const loadTone = load > 1 ? "bad" : load > 0.85 ? "warn" : "ok";
  const bufferPct = Math.round(buffer.fill * 100);
  const boostLeft = buffer.boostActive && buffer.boostUntil !== null ? buffer.boostUntil - now : 0;
  const cooldownLeft = !buffer.boostActive && buffer.boostReadyAt !== null ? buffer.boostReadyAt - now : 0;
  const boostReady = buffer.ready && !buffer.boostActive && cooldownLeft <= 0 && stats.usedSlots > 0;
  const boostProgress = buffer.boostActive ? boostLeft / BOOST_DURATION_MS : 0;

  return (
    <div className="ohud" onClick={(e) => e.stopPropagation()}>
      <div className="ohud-row" title={`Нагрузка сети: ${formatPower(stats.totalPowerWatts)} из ${formatPower(stats.availablePowerWatts)}`}>
        <Zap className="ohud-icon text-yellow-400" />
        <span className="ohud-label">СЕТЬ</span>
        <span className="ohud-bar">
          {segments(Math.min(load, 1)).map((on, i) => (
            <i key={i} className={cn("ohud-seg", on && `ohud-seg-${loadTone}`)} />
          ))}
        </span>
        <span className={cn("ohud-value", `ohud-${loadTone}`)}>{loadPct}%</span>
      </div>

      <button
        type="button"
        className={cn("ohud-row ohud-btn", buffer.isFull && "ohud-full")}
        onClick={onClaim}
        disabled={isClaiming || !buffer.claimable}
        title={
          !buffer.ready
            ? "Буфер синхронизируется…"
            : buffer.claimable
            ? `${buffer.perMiner ? "Собрать всё" : "Собрать"} ${formatOVKRate(buffer.amount)} OVK${buffer.claimExp > 0 ? ` · +${buffer.claimExp} EXP` : ""}${buffer.fullMiners > 0 ? ` · полных буферов: ${buffer.fullMiners}` : ""}`
            : "Буфер пуст"
        }
      >
        <Coins className="ohud-icon text-ovk-400" />
        <span className="ohud-label">БУФ</span>
        <span className="ohud-bar">
          {segments(buffer.fill).map((on, i) => (
            <i key={i} className={cn("ohud-seg", on && (buffer.isFull ? "ohud-seg-gold" : "ohud-seg-ok"))} />
          ))}
        </span>
        <span className="ohud-value">{buffer.isFull ? "FULL" : buffer.fullMiners > 0 ? `${buffer.fullMiners}!` : `${bufferPct}%`}</span>
      </button>

      <button
        type="button"
        className={cn("ohud-row ohud-btn ohud-boost", buffer.boostActive && "ohud-boost-on", boostReady && "ohud-boost-ready")}
        onClick={onBoost}
        disabled={!boostReady || isBoosting}
        title={`Мини-буст: +${BOOST_PERCENT}% к добыче на 2 минуты, перезарядка 30 минут`}
      >
        <Rocket className="ohud-icon" />
        <span className="ohud-label">БУСТ</span>
        {buffer.boostActive ? (
          <span className="ohud-bar">
            {segments(boostProgress).map((on, i) => (
              <i key={i} className={cn("ohud-seg", on && "ohud-seg-boost")} />
            ))}
          </span>
        ) : (
          <span className="ohud-text">{boostReady ? `+${BOOST_PERCENT}%` : cooldownLeft > 0 ? "ПЕРЕЗАРЯДКА" : "—"}</span>
        )}
        <span className="ohud-value">
          {buffer.boostActive ? formatCountdown(boostLeft) : cooldownLeft > 0 ? formatCountdown(cooldownLeft) : "GO"}
        </span>
      </button>

      <button
        type="button"
        className={cn("ohud-row ohud-btn", (heat === "hot" || heat === "critical") && "ohud-full")}
        onClick={onHeat}
        title={`Температура ${systems.temp.toFixed(0)}°C · охлаждение ур. ${systems.coolingLevel}${systems.heatMult < 1 ? ` · штраф −${Math.round((1 - systems.heatMult) * 100)}%` : ""}`}
      >
        <Thermometer className="ohud-icon text-px-cyan" />
        <span className="ohud-label">TEMP</span>
        <span className="ohud-bar">
          {segments(heatFill).map((on, i) => (
            <i key={i} className={cn("ohud-seg", on && `ohud-seg-${heatTone}`)} />
          ))}
        </span>
        <span className={cn("ohud-value", `ohud-${heatTone}`)}>{systems.temp.toFixed(0)}°</span>
      </button>

      <div className="ohud-rate">
        {formatOVKRate(buffer.rate)} OVK/мин · {POOL_MODE_INFO[systems.poolMode].short}
        {systems.prestigeLevel > 0 ? ` · P${systems.prestigeLevel}` : ""}
      </div>
    </div>
  );
}
