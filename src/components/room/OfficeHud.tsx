"use client";

import { useState } from "react";
import { Rocket, Zap, Coins, Thermometer, TrendingUp, HelpCircle, X } from "lucide-react";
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

const HELP_ROWS: { key: string; title: string; text: string }[] = [
  { key: "net", title: "СЕТЬ", text: "Сколько мощности генераторов съедают майнеры. Выше 100% — часть майнеров работает на −50%. Купите генератор, чтобы поднять лимит." },
  { key: "buf", title: "БУФЕР", text: "Добытые OVK копятся в буфере. Нажмите, чтобы собрать их на баланс. Полный буфер (FULL) перестаёт копить — забирайте чаще." },
  { key: "boost", title: "БУСТ", text: `Кнопка GO запускает мини-буст: +${BOOST_PERCENT}% к добыче на 2 минуты, затем перезарядка 30 минут.` },
  { key: "temp", title: "ТЕМП", text: "Температура комнаты. Перегрев снижает добычу. Нажмите, чтобы открыть охлаждение и системы офиса." },
  { key: "rate", title: "ДОХОД", text: "Итоговая добыча OVK в минуту с учётом сети, буста, температуры и режима пула." },
];

export function OfficeHud({ stats, buffer, now, isBoosting, onBoost, onClaim, isClaiming, systems, onHeat }: OfficeHudProps) {
  const [helpOpen, setHelpOpen] = useState(false);
  const heat = getHeatState(systems.temp);
  const heatTone = heat === "critical" ? "bad" : heat === "hot" ? "bad" : heat === "warm" ? "warn" : "ok";
  const heatFill = Math.min(1, Math.max(0, (systems.temp - 20) / 80));
  const heatText = heat === "critical" ? "Критично!" : heat === "hot" ? "Перегрев" : heat === "warm" ? "Тепло" : "Норма";
  const load = stats.availablePowerWatts > 0 ? stats.totalPowerWatts / stats.availablePowerWatts : stats.totalPowerWatts > 0 ? 1 : 0;
  const loadPct = Math.round(load * 100);
  const loadTone = load > 1 ? "bad" : load > 0.85 ? "warn" : "ok";
  const bufferPct = Math.round(buffer.fill * 100);
  const boostLeft = buffer.boostActive && buffer.boostUntil !== null ? buffer.boostUntil - now : 0;
  const cooldownLeft = !buffer.boostActive && buffer.boostReadyAt !== null ? buffer.boostReadyAt - now : 0;
  const boostReady = buffer.ready && !buffer.boostActive && cooldownLeft <= 0 && stats.usedSlots > 0;
  const boostProgress = buffer.boostActive ? boostLeft / BOOST_DURATION_MS : 0;

  const bufferHint = !buffer.ready
    ? "Синхронизация…"
    : buffer.claimable
    ? `Собрать ${formatOVKRate(buffer.amount)} OVK`
    : "Пока пусто";
  const boostHint = buffer.boostActive
    ? `+${BOOST_PERCENT}% активен`
    : cooldownLeft > 0
    ? "Перезарядка"
    : boostReady
    ? `Нажми GO: +${BOOST_PERCENT}%`
    : "Нужен майнер";

  return (
    <section className="ohud" onClick={(e) => e.stopPropagation()} aria-label="Параметры комнаты">
      <div className="ohud-grid">
        <div
          className={cn("ohud-cell", `ohud-tone-${loadTone}`)}
          title={`Нагрузка сети: ${formatPower(stats.totalPowerWatts)} из ${formatPower(stats.availablePowerWatts)}. Выше 100% майнеры теряют 50% добычи.`}
        >
          <div className="ohud-head">
            <Zap className="ohud-icon text-yellow-400" />
            <span className="ohud-label">СЕТЬ</span>
            <span className={cn("ohud-value", `ohud-${loadTone}`)}>{loadPct}%</span>
          </div>
          <span className="ohud-bar">
            {segments(Math.min(load, 1)).map((on, i) => (
              <i key={i} className={cn("ohud-seg", on && `ohud-seg-${loadTone}`)} />
            ))}
          </span>
          <span className="ohud-sub">
            {formatPower(stats.totalPowerWatts)} / {formatPower(stats.availablePowerWatts)}
          </span>
        </div>

        <button
          type="button"
          className={cn("ohud-cell ohud-btn", buffer.isFull && "ohud-full")}
          onClick={onClaim}
          disabled={isClaiming || !buffer.claimable}
          title={
            !buffer.ready
              ? "Буфер синхронизируется…"
              : buffer.claimable
              ? `${buffer.perMiner ? "Собрать всё" : "Собрать"} ${formatOVKRate(buffer.amount)} OVK${buffer.claimExp > 0 ? ` · +${buffer.claimExp} EXP` : ""}${buffer.fullMiners > 0 ? ` · полных буферов: ${buffer.fullMiners}` : ""}`
              : "Буфер пуст: добыча копится автоматически"
          }
        >
          <div className="ohud-head">
            <Coins className="ohud-icon text-ovk-400" />
            <span className="ohud-label">БУФЕР</span>
            <span className="ohud-value">{buffer.isFull ? "FULL" : buffer.fullMiners > 0 ? `${buffer.fullMiners}!` : `${bufferPct}%`}</span>
          </div>
          <span className="ohud-bar">
            {segments(buffer.fill).map((on, i) => (
              <i key={i} className={cn("ohud-seg", on && (buffer.isFull ? "ohud-seg-gold" : "ohud-seg-ok"))} />
            ))}
          </span>
          <span className="ohud-sub">{isClaiming ? "Сбор…" : bufferHint}</span>
        </button>

        <button
          type="button"
          className={cn("ohud-cell ohud-btn ohud-boost", buffer.boostActive && "ohud-boost-on", boostReady && "ohud-boost-ready")}
          onClick={onBoost}
          disabled={!boostReady || isBoosting}
          title={`Мини-буст: +${BOOST_PERCENT}% к добыче на 2 минуты, перезарядка 30 минут`}
        >
          <div className="ohud-head">
            <Rocket className="ohud-icon" />
            <span className="ohud-label">БУСТ</span>
            <span className={cn("ohud-value", boostReady && "ohud-go")}>
              {buffer.boostActive ? formatCountdown(boostLeft) : cooldownLeft > 0 ? formatCountdown(cooldownLeft) : "GO"}
            </span>
          </div>
          <span className="ohud-bar">
            {segments(buffer.boostActive ? boostProgress : boostReady ? 1 : 0).map((on, i) => (
              <i key={i} className={cn("ohud-seg", on && "ohud-seg-boost")} />
            ))}
          </span>
          <span className="ohud-sub">{boostHint}</span>
        </button>

        <button
          type="button"
          className={cn("ohud-cell ohud-btn", (heat === "hot" || heat === "critical") && "ohud-full")}
          onClick={onHeat}
          title={`Температура ${systems.temp.toFixed(0)}°C · охлаждение ур. ${systems.coolingLevel}${systems.heatMult < 1 ? ` · штраф −${Math.round((1 - systems.heatMult) * 100)}%` : ""}`}
        >
          <div className="ohud-head">
            <Thermometer className="ohud-icon text-px-cyan" />
            <span className="ohud-label">ТЕМП</span>
            <span className={cn("ohud-value", `ohud-${heatTone}`)}>{systems.temp.toFixed(0)}°C</span>
          </div>
          <span className="ohud-bar">
            {segments(heatFill).map((on, i) => (
              <i key={i} className={cn("ohud-seg", on && `ohud-seg-${heatTone}`)} />
            ))}
          </span>
          <span className="ohud-sub">
            {heatText}
            {systems.heatMult < 1 ? ` · −${Math.round((1 - systems.heatMult) * 100)}%` : ""}
          </span>
        </button>

        <div className="ohud-cell ohud-cell-rate" title="Итоговая добыча с учётом всех бонусов и штрафов">
          <div className="ohud-head">
            <TrendingUp className="ohud-icon text-px-yellow" />
            <span className="ohud-label">ДОХОД</span>
          </div>
          <span className="ohud-rate">{formatOVKRate(buffer.rate)}</span>
          <span className="ohud-sub">
            OVK/мин · {POOL_MODE_INFO[systems.poolMode].short}
            {systems.prestigeLevel > 0 ? ` · P${systems.prestigeLevel}` : ""}
          </span>
        </div>

        <button
          type="button"
          className={cn("ohud-help-btn", helpOpen && "ohud-help-btn-on")}
          onClick={() => setHelpOpen((v) => !v)}
          aria-expanded={helpOpen}
          aria-label="Что означают показатели"
          title="Что означают показатели"
        >
          {helpOpen ? <X className="w-3 h-3" /> : <HelpCircle className="w-3 h-3" />}
        </button>
      </div>

      {helpOpen && (
        <dl className="ohud-help">
          {HELP_ROWS.map((row) => (
            <div key={row.key} className="ohud-help-row">
              <dt>{row.title}</dt>
              <dd>{row.text}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
