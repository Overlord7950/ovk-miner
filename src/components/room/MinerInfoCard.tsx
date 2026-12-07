"use client";

import type { Miner, UserMiner } from "@/types/game";
import { cn, formatOVKRate, formatPower, getTierColor } from "@/lib/utils";
import { MinerVisual } from "@/components/miners/MinerVisual";
import { getSlotZone, type TMinerStatus } from "@/lib/game/placement";
import { Button } from "@/components/ui/Button";
import { Move, PackageOpen, X, Zap, ZapOff } from "lucide-react";

interface MinerInfoCardProps {
  userMiner: UserMiner;
  status: TMinerStatus;
  /** Общий множитель дохода (бусты аркады + декор) */
  incomeMultiplier: number;
  isMoving: boolean;
  isPending: boolean;
  onMove: () => void;
  onRemove: () => void;
  onClose: () => void;
}

const STATUS_VIEW: Record<TMinerStatus, { label: string; hint: string; className: string }> = {
  working: {
    label: "Работает",
    hint: "Питание есть, майнер приносит доход",
    className: "text-px-green",
  },
  no_power: {
    label: "Нет питания",
    hint: "Не хватает мощности генераторов. Питание раздаётся по порядку слотов — переместите майнер выше или купите генератор",
    className: "text-px-red",
  },
};

/** Информация о майнере, выбранном на сцене офиса */
export function MinerInfoCard({
  userMiner,
  status,
  incomeMultiplier,
  isMoving,
  isPending,
  onMove,
  onRemove,
  onClose,
}: MinerInfoCardProps) {
  const miner = userMiner.miner as Miner | undefined;
  if (!miner || userMiner.slot_index === null) return null;

  const slot = userMiner.slot_index;
  const zone = getSlotZone(slot) === "shelf" ? "Полка" : "Стойка";
  const view = STATUS_VIEW[status];
  const income = status === "working" ? miner.ovk_per_minute * incomeMultiplier : 0;

  return (
    <div className="px-panel mt-4 miner-info-card" role="dialog" aria-label={`Майнер ${miner.name}`}>
      <div className="px-panel-head">
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn("inventory-item-tier !static", getTierColor(miner.tier))}>T{miner.tier}</span>
          <span className="px-title text-[9px] truncate">{miner.name}</span>
        </div>
        <button type="button" onClick={onClose} className="miner-info-close" aria-label="Закрыть">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex gap-3 p-3">
        <div className="miner-info-visual">
          <MinerVisual
            minerId={miner.id}
            tier={miner.tier}
            isActive={status === "working"}
            isPowerDeficit={status === "no_power"}
            size="md"
          />
        </div>

        <dl className="miner-info-stats flex-1 min-w-0">
          <dt>Статус</dt>
          <dd className={cn("flex items-center gap-1", view.className)} title={view.hint}>
            {status === "working" ? <Zap className="w-3 h-3" /> : <ZapOff className="w-3 h-3" />}
            {view.label}
          </dd>

          <dt>Доход</dt>
          <dd className="text-ovk-400">
            {formatOVKRate(income)}/мин
            {incomeMultiplier > 1 && status === "working" && (
              <span className="text-dark-muted"> (×{incomeMultiplier.toFixed(2)})</span>
            )}
          </dd>

          <dt>Мощность</dt>
          <dd className="text-yellow-400">{formatPower(miner.power_watts)}</dd>

          <dt>Место</dt>
          <dd>
            {zone} · слот #{slot + 1}
          </dd>
        </dl>
      </div>

      {status === "no_power" && <p className="miner-info-hint">{view.hint}</p>}

      <div className="flex gap-2 p-3 pt-0">
        <Button
          size="sm"
          variant={isMoving ? "primary" : "secondary"}
          onClick={onMove}
          disabled={isPending}
          className="flex-1 flex items-center justify-center gap-1"
        >
          <Move className="w-4 h-4" />
          {isMoving ? "Выберите слот…" : "Переместить"}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={onRemove}
          isLoading={isPending}
          disabled={isPending}
          className="flex-1 flex items-center justify-center gap-1"
        >
          <PackageOpen className="w-4 h-4" />
          В инвентарь
        </Button>
      </div>
    </div>
  );
}
