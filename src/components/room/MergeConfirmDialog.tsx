"use client";

import { useEffect } from "react";
import { AlertTriangle, ArrowRight, Cable, CircuitBoard, Combine, Fan, X } from "lucide-react";
import type { Miner, UserMiner } from "@/types/game";
import { Button } from "@/components/ui/Button";
import { MinerVisual } from "@/components/miners/MinerVisual";
import { UpgradeBadge } from "@/components/miners/UpgradeBadge";
import { cn, formatOVKRate, formatPower, getTierColor } from "@/lib/utils";
import { getUserMinerIncome } from "@/lib/game/upgrades";
import { MERGE_COUNT, type IMergePartsCost, type IMergePlan } from "@/lib/game/merge";

export interface IMergePreview {
  rateBefore: number;
  rateAfter: number;
  powerBefore: number;
  powerAfter: number;
  availablePower: number;
  mainPoweredAfter: boolean;
  offBefore: number;
  offAfter: number;
  bufferCapBefore: number;
  bufferCapAfter: number;
}

interface MergeConfirmDialogProps {
  plan: IMergePlan;
  target: Miner;
  preview: IMergePreview;
  parts: number;
  partsCost: IMergePartsCost;
  onToggleDonor: (id: string) => void;
  isMerging: boolean;
  error?: string | null;
  slotLabel: (um: UserMiner) => string;
  onConfirm: () => void;
  onCancel: () => void;
}

function signed(value: number, format: (v: number) => string): string {
  if (Math.abs(value) < 1e-9) return "±0";
  return `${value > 0 ? "+" : "−"}${format(Math.abs(value))}`;
}

function MinerRow({ um, role, slotLabel }: { um: UserMiner; role: string; slotLabel: (um: UserMiner) => string }) {
  const level = um.upgrade_level ?? 0;
  return (
    <div className={cn("merge-row", role === "Основной" ? "merge-row-main" : "merge-row-donor")}>
      <div className="merge-row-visual">
        <MinerVisual
          minerId={um.miner_id}
          tier={um.miner?.tier ?? 1}
          rarity={um.miner?.rarity}
          imageUrl={um.miner?.image_url}
          upgradeLevel={level}
          size="sm"
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="merge-role">{role}</span>
          <UpgradeBadge level={level} />
        </div>
        <div className="text-[12px] font-bold text-px-text truncate">{um.miner?.name ?? "Майнер"}</div>
        <div className="px-label">
          {slotLabel(um)} · {formatOVKRate(getUserMinerIncome(um, um.miner))}/мин
        </div>
      </div>
    </div>
  );
}

export function MergeConfirmDialog({
  plan,
  target,
  preview,
  parts,
  partsCost,
  onToggleDonor,
  isMerging,
  error,
  slotLabel,
  onConfirm,
  onCancel,
}: MergeConfirmDialogProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isMerging) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isMerging, onCancel]);

  const upgradedDonors = plan.donors.filter((d) => (d.upgrade_level ?? 0) > 0);
  const placedDonors = plan.donors.filter((d) => d.slot_index !== null);
  const mainLevel = plan.main.upgrade_level ?? 0;
  const rateDelta = preview.rateAfter - preview.rateBefore;
  const powerDelta = preview.powerAfter - preview.powerBefore;
  const bufferDelta = preview.bufferCapAfter - preview.bufferCapBefore;
  const enoughParts = parts >= partsCost.total;
  const chosen = new Set(plan.donors.map((d) => d.id));
  const canMerge = plan.donors.length === 2 && enoughParts;

  return (
    <div className="merge-overlay" role="presentation" onClick={() => !isMerging && onCancel()}>
      <div
        className="px-panel merge-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Подтверждение слияния"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-panel-head">
          <div className="flex items-center gap-2 min-w-0">
            <Combine className="w-4 h-4 text-px-purple" />
            <span className="px-title text-[9px] truncate">Слияние {MERGE_COUNT} → 1</span>
          </div>
          <button type="button" className="miner-info-close" onClick={onCancel} disabled={isMerging} aria-label="Закрыть">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 flex flex-col gap-2">
          <MinerRow um={plan.main} role="Основной" slotLabel={slotLabel} />
          <div className="merge-pick-head px-label">
            Выберите 2 донора · выбрано {plan.donors.length}/2
          </div>
          <div className="merge-pick-list">
            {plan.candidates.map((d) => {
              const on = chosen.has(d.id);
              return (
                <button
                  key={d.id}
                  type="button"
                  className={cn("merge-pick", on && "merge-pick-on")}
                  onClick={() => onToggleDonor(d.id)}
                  disabled={isMerging}
                  aria-pressed={on}
                >
                  <MinerRow
                    um={d}
                    role={on ? `Донор ${plan.donors.findIndex((x) => x.id === d.id) + 1}` : "Кандидат"}
                    slotLabel={slotLabel}
                  />
                </button>
              );
            })}
          </div>

          <div className={cn("merge-parts", !enoughParts && "merge-parts-low")}>
            <span className="merge-part">
              <Fan className="w-3.5 h-3.5" /> Вентиляторы {partsCost.fans}
            </span>
            <span className="merge-part">
              <CircuitBoard className="w-3.5 h-3.5" /> Платы {partsCost.boards}
            </span>
            <span className="merge-part">
              <Cable className="w-3.5 h-3.5" /> Провода {partsCost.wires}
            </span>
            <span className="px-label ml-auto whitespace-nowrap">
              деталей {partsCost.total} / есть {parts}
            </span>
          </div>

          <div className="merge-result">
            <ArrowRight className="w-4 h-4 text-px-green shrink-0" />
            <span className={cn("inventory-item-tier !static", getTierColor(target.tier))}>T{target.tier}</span>
            <span className="text-[12px] font-bold text-px-text truncate">{target.name}</span>
            <span className="px-label ml-auto whitespace-nowrap">остаётся в том же месте</span>
          </div>

          <dl className="miner-info-stats merge-deltas">
            <dt>OVK/мин</dt>
            <dd className={rateDelta >= 0 ? "text-px-green" : "text-px-red"}>
              {formatOVKRate(preview.rateBefore)} → {formatOVKRate(preview.rateAfter)} ({signed(rateDelta, formatOVKRate)})
            </dd>
            <dt>Мощность</dt>
            <dd className={preview.powerAfter > preview.availablePower ? "text-px-red" : "text-yellow-400"}>
              {formatPower(preview.powerBefore)} → {formatPower(preview.powerAfter)} ({signed(powerDelta, formatPower)}) из{" "}
              {formatPower(preview.availablePower)}
            </dd>
            <dt>Буфер</dt>
            <dd className={bufferDelta >= 0 ? "text-px-green" : "text-px-red"}>
              {formatOVKRate(preview.bufferCapBefore)} → {formatOVKRate(preview.bufferCapAfter)} OVK ({signed(bufferDelta, formatOVKRate)})
            </dd>
          </dl>

          {(upgradedDonors.length > 0 || mainLevel > 0) && (
            <p className="merge-warn">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Прокачка сбросится:{" "}
                {[
                  ...(mainLevel > 0 ? [`основной +${mainLevel}`] : []),
                  ...upgradedDonors.map((d) => `донор +${d.upgrade_level}`),
                ].join(", ")}
                . Новый майнер будет +0.
              </span>
            </p>
          )}
          {placedDonors.length > 0 && (
            <p className="merge-warn">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                {placedDonors.length === 1 ? "Донор стоит" : "Доноры стоят"} в слоте ({placedDonors.map(slotLabel).join(", ")}) — слот
                освободится.
              </span>
            </p>
          )}
          {!preview.mainPoweredAfter && (
            <p className="merge-warn">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>После слияния не хватит мощности: {target.name} будет без питания. Добавьте генератор.</span>
            </p>
          )}
          {preview.offAfter > preview.offBefore && preview.mainPoweredAfter && (
            <p className="merge-warn">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Без питания станет майнеров: {preview.offAfter}.</span>
            </p>
          )}
          {!enoughParts && (
            <p className="merge-warn">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Не хватает {partsCost.total - parts} деталей. Детали дают разборка майнеров, пул и бустеры.</span>
            </p>
          )}
          {error && <p className="text-xs text-px-red">{error}</p>}
        </div>

        <div className="miner-action-grid">
          <Button size="sm" variant="secondary" onClick={onCancel} disabled={isMerging} className="miner-action-half">
            Отмена
          </Button>
          <Button
            size="sm"
            variant="purple"
            onClick={onConfirm}
            isLoading={isMerging}
            disabled={isMerging || !canMerge}
            className="miner-action-half flex items-center justify-center gap-1"
          >
            <Combine className="w-4 h-4" />
            Слить
          </Button>
        </div>
      </div>
    </div>
  );
}
