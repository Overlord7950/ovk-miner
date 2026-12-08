"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BadgeDollarSign, ChevronsUp, Info, Repeat, X, Zap, ZapOff, AlertTriangle } from "lucide-react";
import type { Generator, UserGenerator } from "@/types/game";
import { cn, formatOVK, formatPower, getTierColor } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { GeneratorVisual } from "@/components/generators/GeneratorVisual";
import { UpgradeBadge } from "@/components/miners/UpgradeBadge";
import { MinerSellConfirm } from "./MinerSellConfirm";
import { InspectStage } from "./InspectStage";
import { getMinerSellPrice } from "@/lib/game/economy";
import {
  GENERATOR_UPGRADE_OUTPUT,
  MAX_UPGRADE_LEVEL,
  clampUpgradeLevel,
  getGeneratorOutput,
  getUpgradeBonusPercent,
  getUpgradeCost,
} from "@/lib/game/upgrades";

interface GeneratorInfoCardProps {
  userGenerator: UserGenerator;
  generator: Generator;
  isSlotActive: boolean;
  availablePower: number;
  demandPower: number;
  poweredPower: number;
  offMiners: number;
  balance: number;
  isBusy: boolean;
  onLevelUp: () => void;
  onSell: () => void;
  onClose: () => void;
  sellError?: string | null;
}

type TView = "main" | "info" | "sell";

export function GeneratorInfoCard({
  userGenerator,
  generator,
  isSlotActive,
  availablePower,
  demandPower,
  poweredPower,
  offMiners,
  balance,
  isBusy,
  onLevelUp,
  onSell,
  onClose,
  sellError,
}: GeneratorInfoCardProps) {
  const [view, setView] = useState<TView>("main");

  useEffect(() => {
    setView("main");
  }, [userGenerator.id]);

  useEffect(() => {
    if (sellError) setView("sell");
  }, [sellError]);

  const level = clampUpgradeLevel(userGenerator.upgrade_level);
  const output = getGeneratorOutput(generator, level);
  const nextOutput = level < MAX_UPGRADE_LEVEL ? getGeneratorOutput(generator, level + 1) : null;
  const levelCost = getUpgradeCost(Math.max(1, generator.price_ovk), level);
  const canLevelUp = levelCost !== null && balance >= levelCost && !isBusy;
  const sellPrice = getMinerSellPrice(generator.price_ovk);
  const share = availablePower > 0 && isSlotActive ? output / availablePower : 0;
  const load = availablePower > 0 ? Math.min(demandPower / availablePower, 9.99) : demandPower > 0 ? 9.99 : 0;
  const powerAfterSell = availablePower - (isSlotActive ? output : 0);
  const sellCausesDeficit = isSlotActive && poweredPower > powerAfterSell;

  const toggle = (next: TView) => {
    if (isBusy) return;
    setView((prev) => (prev === next ? "main" : next));
  };

  return (
    <div className="px-panel miner-info-card gen-info-card" role="dialog" aria-label={`Генератор ${generator.name}`}>
      <div className="px-panel-head">
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn("inventory-item-tier !static", getTierColor(generator.tier))}>T{generator.tier}</span>
          <span className="px-title text-[9px] truncate">{generator.name}</span>
          <UpgradeBadge level={level} />
        </div>
        <button type="button" onClick={onClose} className="miner-info-close" aria-label="Закрыть" disabled={isBusy}>
          <X className="w-4 h-4" />
        </button>
      </div>

      <InspectStage
        caption={`#${generator.id} · T${generator.tier} · слот ${userGenerator.slot_index}${level > 0 ? ` · +${level}` : ""}`}
        tone={!isSlotActive ? "off" : offMiners > 0 ? "warn" : "ok"}
      >
        <GeneratorVisual
          generatorId={generator.id}
          tier={generator.tier}
          iconKey={generator.icon_key}
          imageUrl={generator.image_url}
          isActive={isSlotActive}
          size="xl"
        />
      </InspectStage>

      <dl className="miner-info-stats miner-info-grid">
        <dt>Статус</dt>
        <dd className={cn("flex items-center gap-1", isSlotActive ? "text-px-green" : "text-px-red")}>
          {isSlotActive ? <Zap className="w-3 h-3" /> : <ZapOff className="w-3 h-3" />}
          {isSlotActive ? "Работает" : "Слот закрыт — не выдаёт мощность"}
        </dd>
        <dt>Модель</dt>
        <dd>
          №{generator.id} · тир {generator.tier} · +{level}/+{MAX_UPGRADE_LEVEL}
        </dd>
        <dt>Слот</dt>
        <dd>#{userGenerator.slot_index}</dd>
        <dt>Выработка</dt>
        <dd className="text-yellow-400">{formatPower(output)}</dd>
        <dt>Доля сети</dt>
        <dd>{(share * 100).toFixed(1)}% от {formatPower(availablePower)}</dd>
        <dt>Баланс</dt>
        <dd className={availablePower >= demandPower ? "text-px-green" : "text-px-red"}>
          {availablePower >= demandPower
            ? `запас ${formatPower(availablePower - demandPower)}`
            : `дефицит ${formatPower(demandPower - availablePower)} · −50% у ${offMiners} майн.`}
        </dd>
        <dt>Цена</dt>
        <dd className="text-ovk-400">{formatOVK(generator.price_ovk)} OVK</dd>
      </dl>

      <div className="gen-load-row">
        <div className="flex items-center justify-between gap-2">
          <span className="miner-claim-label">Нагрузка сети</span>
          <span className={cn("miner-claim-label", offMiners > 0 ? "text-px-red" : "text-px-green")}>
            {formatPower(demandPower)} / {formatPower(availablePower)}
          </span>
        </div>
        <div className="px-bar mt-1">
          <div
            className="px-bar-fill"
            style={{
              width: `${Math.min(load, 1) * 100}%`,
              background: offMiners > 0 ? "var(--px-red)" : load > 0.85 ? "var(--px-yellow)" : "var(--px-green)",
            }}
          />
        </div>
        {offMiners > 0 && (
          <p className="miner-info-hint !mx-0 !mb-0 mt-2 flex items-start gap-1">
            <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
            Дефицит мощности: {offMiners} майнер(ов) без питания добывают только 50%. Прокачайте или купите генератор.
          </p>
        )}
      </div>

      {view === "info" && (
        <dl className="miner-info-stats miner-info-details">
          <dt>Модель</dt>
          <dd>#{generator.id} · тир {generator.tier}</dd>
          <dt>Базовая выработка</dt>
          <dd>{formatPower(generator.power_output_watts)}</dd>
          <dt>Прокачка</dt>
          <dd>
            +{level} / +{MAX_UPGRADE_LEVEL} · выработка +{getUpgradeBonusPercent(GENERATOR_UPGRADE_OUTPUT, level)}%
          </dd>
          <dt>Следующий +</dt>
          <dd>
            {nextOutput !== null && levelCost !== null
              ? `${formatPower(nextOutput)} за ${formatOVK(levelCost)} OVK`
              : "Максимум"}
          </dd>
          <dt>Доля сети</dt>
          <dd>{(share * 100).toFixed(1)}%</dd>
          <dt>Запитано</dt>
          <dd>{formatPower(poweredPower)} из {formatPower(availablePower)}</dd>
          <dt>Продажа</dt>
          <dd>{formatOVK(sellPrice)} OVK (50%)</dd>
          <dt>Установлен</dt>
          <dd>{new Date(userGenerator.purchased_at).toLocaleDateString("ru-RU")}</dd>
          {generator.description && (
            <>
              <dt>Описание</dt>
              <dd>{generator.description}</dd>
            </>
          )}
        </dl>
      )}

      {view === "sell" && (
        <>
          {sellCausesDeficit && (
            <p className="miner-info-hint flex items-start gap-1">
              <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
              После продажи останется {formatPower(Math.max(0, powerAfterSell))} — часть майнеров отключится.
            </p>
          )}
          <MinerSellConfirm
            minerName={generator.name}
            amount={sellPrice}
            isSelling={isBusy}
            error={sellError}
            onConfirm={() => {
              if (!isBusy) onSell();
            }}
            onCancel={() => setView("main")}
          />
        </>
      )}

      <div className="miner-action-grid">
        <Button
          size="sm"
          variant={view === "info" ? "primary" : "secondary"}
          onClick={() => toggle("info")}
          className="flex items-center justify-center gap-1"
        >
          <Info className="w-4 h-4" />
          Инфо
        </Button>
        <Link
          href="/shop#generators"
          className={cn("px-btn px-btn-sm px-btn-secondary flex items-center justify-center gap-1", isBusy && "pointer-events-none opacity-60")}
        >
          <Repeat className="w-4 h-4" />
          Заменить
        </Link>
        <Button
          size="sm"
          variant={view === "sell" ? "danger" : "secondary"}
          onClick={() => toggle("sell")}
          disabled={isBusy}
          title={`Вернуть 50% цены: ${formatOVK(sellPrice)} OVK`}
          className="miner-action-half flex items-center justify-center gap-1"
        >
          <BadgeDollarSign className="w-4 h-4 shrink-0" />
          <span className="truncate">Продать +{formatOVK(sellPrice)}</span>
        </Button>
        <Button
          size="sm"
          variant={level >= MAX_UPGRADE_LEVEL ? "ghost" : "gold"}
          onClick={onLevelUp}
          disabled={!canLevelUp}
          isLoading={isBusy && view !== "sell"}
          className="miner-action-full flex items-center justify-center gap-1"
        >
          <ChevronsUp className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {levelCost !== null && nextOutput !== null
              ? `Прокачать +${level + 1} · ${formatPower(nextOutput)} · ${formatOVK(levelCost)}`
              : "Макс. +3"}
          </span>
        </Button>
      </div>
    </div>
  );
}
