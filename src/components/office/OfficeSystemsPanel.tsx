"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Boxes,
  Coins,
  Crown,
  Fan,
  Layers,
  Loader2,
  Recycle,
  Snowflake,
  Sparkles,
  Thermometer,
  Wand2,
  Wrench,
} from "lucide-react";
import { useGame } from "@/context/GameContext";
import { useSfx } from "@/hooks/useSfx";
import { cn, formatOVK, formatOVKRate } from "@/lib/utils";
import { getFreeSlots, getMinerCapacity } from "@/lib/game/placement";
import {
  MAX_COOLING_LEVEL,
  MAX_PRESTIGE,
  POOL_MODES,
  POOL_MODE_COOLDOWN_MS,
  POOL_MODE_INFO,
  SERVICE_COOLDOWN_MS,
  SERVICE_PARTS_COST,
  cooldownLeft,
  getDisassembleParts,
  getHeatState,
  type TPoolMode,
} from "@/lib/game/systems";
import { MinerVisual } from "@/components/miners/MinerVisual";

function formatLeft(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const HEAT_LABELS = { cool: "Норма", warm: "Тепло", hot: "Перегрев −15%", critical: "Критично −30%" } as const;

export function OfficeSystemsPanel() {
  const {
    profile,
    stats,
    buffer,
    systems,
    userMiners,
    miners,
    claimEarnings,
    releaseFullBuffers,
    autoFillOffice,
    changePoolMode,
    serviceOfficeNow,
    buyOfficeCooler,
    disassembleUserMiners,
    migrateDataCenter,
  } = useGame();
  const sfx = useSfx();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirmPrestige, setConfirmPrestige] = useState(false);
  const [confirmScrap, setConfirmScrap] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(id);
  }, [notice]);

  const inventory = useMemo(
    () =>
      userMiners
        .filter((um) => um.slot_index === null)
        .map((um) => ({ ...um, miner: um.miner ?? miners.find((m) => m.id === um.miner_id) }))
        .sort((a, b) => (a.miner?.id ?? 0) - (b.miner?.id ?? 0)),
    [userMiners, miners]
  );

  useEffect(() => {
    setPicked((prev) => {
      const valid = new Set(inventory.map((um) => um.id));
      const next = new Set(Array.from(prev).filter((id) => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [inventory]);

  if (!profile || !stats) return null;

  const run = async (key: string, op: () => Promise<{ success: boolean; message: string }>, okSound: "block" | "buy" | "merge" | "equip" = "block") => {
    if (busy) return;
    setBusy(key);
    try {
      const result = await op();
      sfx(result.success ? okSound : "error");
      setNotice({ ok: result.success, text: result.message });
      return result;
    } finally {
      setBusy(null);
    }
  };

  const freeSlots = getFreeSlots(userMiners, getMinerCapacity(profile)).length;
  const heat = getHeatState(systems.temp);
  const modeLeft = cooldownLeft(systems.poolModeAt, POOL_MODE_COOLDOWN_MS, now);
  const serviceLeft = cooldownLeft(systems.servicedAt, SERVICE_COOLDOWN_MS, now);
  const level = profile.player_level || 1;
  const canPrestige = systems.prestigeLevel < MAX_PRESTIGE && level >= systems.prestigeRequired;
  const pickedParts = inventory
    .filter((um) => picked.has(um.id))
    .reduce((sum, um) => sum + getDisassembleParts(um.miner?.tier ?? 1, um.upgrade_level), 0);
  const heatPct = Math.min(100, Math.max(0, ((systems.temp - 20) / 80) * 100));

  return (
    <section id="office-systems" className="px-panel osys">
      <div className="px-panel-head">
        <div className="flex items-center gap-2">
          <span className="px-icon" style={{ "--px-icon": "var(--px-cyan-dk)" } as React.CSSProperties}>
            <Wrench className="w-4 h-4" />
          </span>
          <span className="px-title text-[10px]">Управление дата-центром</span>
        </div>
        <span className="font-pixel text-[9px] text-px-yellow">
          ×{systems.systemMult.toFixed(2)}
        </span>
      </div>

      {notice && (
        <div className={cn("osys-notice", notice.ok ? "osys-notice-ok" : "osys-notice-err")} role={notice.ok ? "status" : "alert"}>
          {notice.text}
        </div>
      )}

      <div className="osys-grid">
        <div className="osys-card">
          <div className="osys-card-title">
            <Coins className="w-3.5 h-3.5" /> Массовые действия
          </div>
          <button
            type="button"
            className="px-btn px-btn-sm px-btn-gold w-full"
            disabled={!!busy || buffer.fullMiners === 0}
            onClick={() =>
              void run("full", async () => {
                const r = await releaseFullBuffers();
                return r.success
                  ? {
                      success: true,
                      message: `Освобождено ${r.releasedCount ?? 0} майн. · +${formatOVKRate(r.amount ?? 0)} OVK · +${r.expGained ?? 0} EXP${r.partsGained ? ` · +${r.partsGained} дет.` : ""}`,
                    }
                  : r;
              })
            }
          >
            {busy === "full" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Layers className="w-3 h-3" />}
            Собрать полные ({buffer.fullMiners})
          </button>
          <button
            type="button"
            className="px-btn px-btn-sm px-btn-secondary w-full"
            disabled={!!busy || !buffer.claimable}
            onClick={() =>
              void run("all", async () => {
                const r = await claimEarnings();
                return r.success
                  ? { success: true, message: `Собрано ${formatOVKRate(r.amount ?? 0)} OVK · +${r.expGained ?? 0} EXP${r.partsGained ? ` · +${r.partsGained} дет.` : ""}` }
                  : r;
              })
            }
          >
            {busy === "all" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Coins className="w-3 h-3" />}
            Собрать всё · {formatOVKRate(buffer.amount)}
          </button>
          <button
            type="button"
            className="px-btn px-btn-sm px-btn-secondary w-full"
            disabled={!!busy || freeSlots === 0 || inventory.length === 0}
            onClick={() => void run("fill", autoFillOffice, "equip")}
          >
            {busy === "fill" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
            Авто-заполнить ({Math.min(freeSlots, inventory.length)})
          </button>
        </div>

        <div className="osys-card">
          <div className="osys-card-title">
            <Sparkles className="w-3.5 h-3.5" /> Режим пула
          </div>
          <div className="osys-modes">
            {POOL_MODES.map((mode: TPoolMode) => (
              <button
                key={mode}
                type="button"
                className={cn("osys-mode", systems.poolMode === mode && "osys-mode-on")}
                disabled={!!busy || systems.poolMode === mode || modeLeft > 0 || !systems.ready}
                onClick={() => void run(`mode-${mode}`, () => changePoolMode(mode), "equip")}
                title={POOL_MODE_INFO[mode].hint}
              >
                <span className="font-pixel text-[8px]">{POOL_MODE_INFO[mode].short}</span>
                <span className="osys-mode-label">{POOL_MODE_INFO[mode].label}</span>
              </button>
            ))}
          </div>
          <p className="osys-hint">{POOL_MODE_INFO[systems.poolMode].hint}</p>
          {modeLeft > 0 && <p className="osys-hint">Смена режима через {formatLeft(modeLeft)}</p>}
        </div>

        <div className="osys-card">
          <div className="osys-card-title">
            <Thermometer className="w-3.5 h-3.5" /> Охлаждение
          </div>
          <div className="osys-temp">
            <span className={cn("osys-temp-value", `osys-heat-${heat}`)}>{systems.temp.toFixed(1)}°C</span>
            <span className="osys-hint">{HEAT_LABELS[heat]}</span>
          </div>
          <div className="osys-gauge" aria-hidden>
            <i className={`osys-heat-bg-${heat}`} style={{ width: `${heatPct}%` }} />
          </div>
          <p className="osys-hint">
            Кулеры: {systems.coolingLevel}/{MAX_COOLING_LEVEL} · пыль растёт со временем, плотная установка и дефицит W греют офис
          </p>
          <div className="flex gap-1">
            <button
              type="button"
              className="px-btn px-btn-sm px-btn-secondary flex-1"
              disabled={!!busy || serviceLeft > 0 || profile.balance_ovk < systems.serviceCost}
              onClick={() => void run("service", () => serviceOfficeNow(false), "equip")}
              title="Обслуживание сбрасывает пыль"
            >
              <Wrench className="w-3 h-3" />
              {serviceLeft > 0 ? formatLeft(serviceLeft) : `${formatOVK(systems.serviceCost)}`}
            </button>
            <button
              type="button"
              className="px-btn px-btn-sm px-btn-secondary flex-1"
              disabled={!!busy || serviceLeft > 0 || systems.parts < SERVICE_PARTS_COST}
              onClick={() => void run("service-parts", () => serviceOfficeNow(true), "equip")}
            >
              <Boxes className="w-3 h-3" />
              {SERVICE_PARTS_COST} дет.
            </button>
          </div>
          <button
            type="button"
            className="px-btn px-btn-sm px-btn-gold w-full"
            disabled={!!busy || systems.coolerCost === null || profile.balance_ovk < (systems.coolerCost ?? Infinity)}
            onClick={() => void run("cooler", buyOfficeCooler, "buy")}
          >
            <Snowflake className="w-3 h-3" />
            {systems.coolerCost === null ? "Кулеры: максимум" : `Кулер +1 · ${formatOVK(systems.coolerCost)}`}
          </button>
        </div>

        <div className="osys-card">
          <div className="osys-card-title">
            <Fan className="w-3.5 h-3.5" /> Бонусы стоек
          </div>
          <span className="osys-big">+{systems.rackBonus.toFixed(0)}%</span>
          <p className="osys-hint">Заполненный стеллаж: +3% к скорости буферов. Все майнеры стеллажа одной редкости: ещё +2%. Максимум +20%.</p>
          <p className="osys-hint">
            Множитель: пул ×{POOL_MODE_INFO[systems.poolMode].rate} · нагрев ×{systems.heatMult} · престиж ×{systems.prestigeMult.toFixed(1)}
          </p>
        </div>

        <div className="osys-card osys-card-wide">
          <div className="osys-card-title">
            <Recycle className="w-3.5 h-3.5" /> Разбор на детали · у вас {systems.parts} дет.
          </div>
          {inventory.length === 0 ? (
            <p className="osys-hint">Инвентарь пуст — разбирать нечего. Детали идут на прокачку майнеров (кнопка «Улучшить за детали» в карточке) и обслуживание.</p>
          ) : (
            <>
              <div className="osys-scrap-list">
                {inventory.map((um) => {
                  const on = picked.has(um.id);
                  const parts = getDisassembleParts(um.miner?.tier ?? 1, um.upgrade_level);
                  return (
                    <button
                      key={um.id}
                      type="button"
                      className={cn("osys-scrap", on && "osys-scrap-on")}
                      onClick={() => {
                        setConfirmScrap(false);
                        setPicked((prev) => {
                          const next = new Set(prev);
                          if (next.has(um.id)) next.delete(um.id);
                          else if (next.size < 50) next.add(um.id);
                          return next;
                        });
                      }}
                      title={`${um.miner?.name ?? "Майнер"} → ${parts} дет.`}
                    >
                      {um.miner && (
                        <MinerVisual
                          minerId={um.miner.id}
                          tier={um.miner.tier}
                          rarity={um.miner.rarity}
                          imageUrl={um.miner.image_url}
                          upgradeLevel={um.upgrade_level}
                          size="xs"
                        />
                      )}
                      <span className="osys-scrap-meta">#{um.miner_id} · {parts}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1">
                {confirmScrap ? (
                  <>
                    <button
                      type="button"
                      className="px-btn px-btn-sm px-btn-danger flex-1"
                      disabled={!!busy || picked.size === 0}
                      onClick={() =>
                        void run("scrap", async () => {
                          const r = await disassembleUserMiners(Array.from(picked));
                          if (r.success) setPicked(new Set());
                          setConfirmScrap(false);
                          return r;
                        }, "merge")
                      }
                    >
                      {busy === "scrap" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Recycle className="w-3 h-3" />}
                      Разобрать {picked.size} шт. навсегда
                    </button>
                    <button type="button" className="px-btn px-btn-sm px-btn-ghost" onClick={() => setConfirmScrap(false)}>
                      Отмена
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="px-btn px-btn-sm px-btn-secondary flex-1"
                    disabled={!!busy || picked.size === 0}
                    onClick={() => setConfirmScrap(true)}
                  >
                    <Recycle className="w-3 h-3" />
                    Разобрать выбранные ({picked.size}) → +{pickedParts} дет.
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <div className={cn("osys-card osys-card-wide", systems.prestigeLevel > 0 && "osys-prestige")}>
          <div className="osys-card-title">
            <Crown className="w-3.5 h-3.5" /> Миграция дата-центра · престиж {systems.prestigeLevel}/{MAX_PRESTIGE}
          </div>
          <p className="osys-hint">
            Доступно с уровня {systems.prestigeRequired}. Баланс сбрасывается до 1 OVK, буферы обнуляются; майнеры, генераторы, стойки и уровень сохраняются.
            Награда: +10% к добыче навсегда, бейдж престижа и золотая стойка.
          </p>
          {confirmPrestige ? (
            <div className="flex gap-1">
              <button
                type="button"
                className="px-btn px-btn-sm px-btn-danger flex-1"
                disabled={!!busy || !canPrestige}
                onClick={() =>
                  void run("prestige", async () => {
                    const r = await migrateDataCenter();
                    setConfirmPrestige(false);
                    return r;
                  }, "merge")
                }
              >
                {busy === "prestige" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Crown className="w-3 h-3" />}
                Подтвердить: сбросить {formatOVK(profile.balance_ovk)} OVK
              </button>
              <button type="button" className="px-btn px-btn-sm px-btn-ghost" onClick={() => setConfirmPrestige(false)}>
                Отмена
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="px-btn px-btn-sm px-btn-gold w-full"
              disabled={!!busy || !canPrestige}
              onClick={() => setConfirmPrestige(true)}
            >
              <Crown className="w-3 h-3" />
              {systems.prestigeLevel >= MAX_PRESTIGE
                ? "Максимальный престиж"
                : canPrestige
                ? `Мигрировать → ×${(1 + 0.1 * (systems.prestigeLevel + 1)).toFixed(1)}`
                : `Нужен уровень ${systems.prestigeRequired} (сейчас ${level})`}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
