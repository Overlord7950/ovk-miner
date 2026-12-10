"use client";

import { useEffect, useState } from "react";
import type { Miner, UserMiner } from "@/types/game";
import { calculateROI, cn, formatDuration, formatOVK, formatOVKRate, formatPower, getTierColor } from "@/lib/utils";
import { MinerVisual, getRarityLabel, resolveRarity } from "@/components/miners/MinerVisual";
import { getRackNumberInRoom, getRoomOfSlot, type TMinerStatus } from "@/lib/game/placement";
import { Button } from "@/components/ui/Button";
import { useGame } from "@/context/GameContext";
import { ArrowUpCircle, BadgeDollarSign, ChevronsUp, Coins, Info, Move, PackageOpen, Repeat, X, Zap, ZapOff } from "lucide-react";
import { DEFICIT_INCOME_FACTOR, getMinerSellPrice } from "@/lib/game/economy";
import { MinerSellConfirm } from "./MinerSellConfirm";
import { UpgradeBadge } from "@/components/miners/UpgradeBadge";
import { MERGE_COUNT, type IMergePlan } from "@/lib/game/merge";
import { getMinerBufferCap, getMinerReleaseExp, getMinerReleaseGain, type IMinerBufferProjection } from "@/lib/game/buffer";
import { InspectStage } from "./InspectStage";
import {
  MAX_UPGRADE_LEVEL,
  MINER_UPGRADE_INCOME,
  clampUpgradeLevel,
  getMinerIncome,
  getUpgradeBonusPercent,
  getUpgradeCost,
} from "@/lib/game/upgrades";
import { getMinerTemperature, getPartsUpgradeCost, getReleaseParts, POOL_MODE_INFO, type TPoolMode } from "@/lib/game/systems";


interface MinerInfoCardProps {
  userMiner: UserMiner;
  status: TMinerStatus;
  incomeMultiplier: number;
  totalOvkPerMinute: number;
  unclaimed: number;
  bufferFill: number;
  claimExp: number;
  canClaimBuffer: boolean;
  minerBuffer?: IMinerBufferProjection;
  onRelease: () => void;
  isReleasing: boolean;
  isClaiming: boolean;
  isMoving: boolean;
  isPending: boolean;
  mergePlan: IMergePlan;
  swapCandidates: UserMiner[];
  onClaim: () => void;
  onMove: () => void;
  onRemove: () => void;
  onMerge: () => void;
  onSwap: (userMinerId: string) => void;
  onSell: () => void;
  onLevelUp: () => void;
  isLevelingUp: boolean;
  balance: number;
  isSelling: boolean;
  sellError?: string | null;
  onClose: () => void;
  parts?: number;
  onPartsUpgrade?: () => void;
  officeTemp?: number;
  poolMode?: TPoolMode;
}

type TCardView = "main" | "info" | "swap" | "sell";

const STATUS_VIEW: Record<TMinerStatus, { label: string; hint: string; className: string }> = {
  working: {
    label: "Работает",
    hint: "Питание есть, майнер приносит доход",
    className: "text-px-green",
  },
  no_power: {
    label: "Дефицит −50%",
    hint: "Не хватает мощности генераторов — майнер добывает только 50%. Питание раздаётся по порядку слотов — переместите майнер выше или купите генератор",
    className: "text-px-red",
  },
};

export function MinerInfoCard({
  userMiner,
  status,
  incomeMultiplier,
  totalOvkPerMinute,
  unclaimed,
  bufferFill,
  claimExp,
  canClaimBuffer,
  minerBuffer,
  onRelease,
  isReleasing,
  isClaiming,
  isMoving,
  isPending,
  mergePlan,
  swapCandidates,
  onClaim,
  onMove,
  onRemove,
  onMerge,
  onSwap,
  onSell,
  onLevelUp,
  isLevelingUp,
  balance,
  isSelling,
  sellError,
  onClose,
  parts = 0,
  onPartsUpgrade,
  officeTemp = 30,
  poolMode = "ovk",
}: MinerInfoCardProps) {
  const { profile } = useGame();
  const [view, setView] = useState<TCardView>("main");

  useEffect(() => {
    setView("main");
  }, [userMiner.id]);

  const miner = userMiner.miner as Miner | undefined;
  if (!miner || userMiner.slot_index === null) return null;

  const slot = userMiner.slot_index;
  const zone = `Комната ${getRoomOfSlot(slot)} · стеллаж #${getRackNumberInRoom(slot, profile) + 1}`;
  const statusView = STATUS_VIEW[status];
  const level = clampUpgradeLevel(userMiner.upgrade_level);
  const levelIncome = getMinerIncome(miner, level);
  const nextIncome = level < MAX_UPGRADE_LEVEL ? getMinerIncome(miner, level + 1) : null;
  const levelCost = getUpgradeCost(miner.price_ovk, level);
  const busy = isPending || isSelling || isLevelingUp;
  const canAffordLevel = levelCost !== null && balance >= levelCost;
  const canLevelUp = levelCost !== null && canAffordLevel && !busy;
  const mergeTarget = mergePlan.target;
  const mergeHave = mergePlan.have;
  const mergeReady = mergePlan.ready;
  const canMerge = mergeReady && !busy;
  const mergeWhere =
    mergePlan.candidates.length === 0
      ? "других копий нет ни в инвентаре, ни в слотах"
      : `найдено: в инвентаре ${mergePlan.inventoryCount}, в слотах ${mergePlan.placedCount}`;
  const income = levelIncome * incomeMultiplier * (status === "working" ? 1 : DEFICIT_INCOME_FACTOR);
  const share = totalOvkPerMinute > 0 ? income / totalOvkPerMinute : 0;
  const legacyBuffer = Math.max(0, unclaimed * share);
  const perMiner = Boolean(minerBuffer);
  const ownAmount = minerBuffer ? minerBuffer.amount : legacyBuffer;
  const ownFill = minerBuffer ? minerBuffer.fill : bufferFill;
  const ownCap = minerBuffer ? minerBuffer.cap : getMinerBufferCap(levelIncome);
  const ownExp = minerBuffer
    ? getMinerReleaseGain(minerBuffer.expFull, minerBuffer.amount, minerBuffer.cap, POOL_MODE_INFO[poolMode].exp)
    : claimExp;
  const expFull = minerBuffer ? minerBuffer.expFull : getMinerReleaseExp(miner.tier, level);
  const canClaim = perMiner ? Boolean(minerBuffer?.claimable) && !isReleasing && !isClaiming : canClaimBuffer && !isClaiming;
  const rarity = getRarityLabel(resolveRarity(miner.id, miner.rarity));
  const roi = calculateROI(miner.price_ovk, levelIncome);
  const efficiency = miner.power_watts > 0 ? levelIncome / miner.power_watts : 0;

  const toggle = (next: TCardView) => {
    if (isSelling) return;
    setView((prev) => (prev === next ? "main" : next));
  };
  const sellPrice = getMinerSellPrice(miner.price_ovk);
  const partsCost = getPartsUpgradeCost(miner.tier, level);
  const canPartsUpgrade = partsCost !== null && parts >= partsCost && !busy && Boolean(onPartsUpgrade);
  const temp = getMinerTemperature(officeTemp, miner.tier, status === "working", 1);
  const poolInfo = POOL_MODE_INFO[poolMode];
  const releaseParts = poolInfo.parts ? getReleaseParts(miner.tier, level, ownFill) : 0;

  return (
    <div className="px-panel mt-4 miner-info-card" role="dialog" aria-label={`Майнер ${miner.name}`}>
      <div className="px-panel-head">
        <div className="flex items-center gap-2 min-w-0">
          <span className={cn("inventory-item-tier !static", getTierColor(miner.tier))}>T{miner.tier}</span>
          <span className="px-title text-[9px] truncate">{miner.name}</span>
          <UpgradeBadge level={level} />
        </div>
        <button type="button" onClick={onClose} className="miner-info-close" aria-label="Закрыть">
          <X className="w-4 h-4" />
        </button>
      </div>

      <InspectStage
        caption={`#${miner.id} · ${rarity} · T${miner.tier}${level > 0 ? ` · +${level}` : ""}`}
        tone={status === "working" ? "ok" : "warn"}
      >
        <MinerVisual
          minerId={miner.id}
          tier={miner.tier}
          imageUrl={miner.image_url}
          rarity={miner.rarity}
          upgradeLevel={level}
          isActive={status === "working" || status === "no_power"}
          isPowerDeficit={status === "no_power"}
          size="xl"
        />
      </InspectStage>

      <dl className="miner-info-stats miner-info-grid">
        <dt>Статус</dt>
        <dd className={cn("flex items-center gap-1", statusView.className)} title={statusView.hint}>
          {status === "working" ? <Zap className="w-3 h-3" /> : <ZapOff className="w-3 h-3" />}
          {statusView.label}
        </dd>

        <dt>Модель</dt>
        <dd>
          №{miner.id} · {rarity} · тир {miner.tier}
        </dd>

        <dt>Прокачка</dt>
        <dd className="text-px-yellow">
          +{level} / +{MAX_UPGRADE_LEVEL}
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

        <dt>Буфер</dt>
        <dd className={ownAmount > 0 ? "text-px-green" : "text-dark-muted"}>
          {formatOVKRate(ownAmount)} / {formatOVKRate(ownCap)} OVK
        </dd>

        <dt>EXP</dt>
        <dd className="text-px-purple">
          +{ownExp} сейчас · {Math.floor(expFull * poolInfo.exp)} при полном буфере
        </dd>

        <dt>Состояние</dt>
        <dd className={temp >= 80 ? "text-px-red" : temp >= 65 ? "text-px-yellow" : "text-px-cyan"}>
          {temp.toFixed(0)}°C · пул {poolInfo.short}
          {releaseParts > 0 ? ` · +${releaseParts} дет.` : ""}
        </dd>
      </dl>

      {status === "no_power" && <p className="miner-info-hint">{statusView.hint}</p>}

      <div className="miner-claim-row">
        <div className="min-w-0 flex-1">
          <div className="miner-claim-label">{perMiner ? "Буфер майнера" : "Накоплено в офисе"}</div>
          <div className="miner-claim-value">{formatOVKRate(perMiner ? ownAmount : unclaimed)} OVK</div>
          <div className="miner-buffer-bar" aria-label={`Буфер заполнен на ${Math.round(ownFill * 100)}%`}>
            <span
              className={cn("miner-buffer-fill", ownFill >= 0.999 && "miner-buffer-full")}
              style={{ width: `${Math.round(ownFill * 100)}%` }}
            />
          </div>
          <div className="miner-claim-label">
            {ownFill >= 0.999 ? "Заполнен — майнер простаивает" : `${Math.round(ownFill * 100)}%`}
            {ownExp > 0 ? ` · +${ownExp} EXP` : ""}
          </div>
        </div>
        <Button
          size="sm"
          variant="gold"
          onClick={perMiner ? onRelease : onClaim}
          isLoading={perMiner ? isReleasing : isClaiming}
          disabled={!canClaim}
          title={
            perMiner
              ? canClaim
                ? `Освободить ${formatOVKRate(ownAmount)} OVK и получить +${ownExp} EXP`
                : "Буфер майнера пуст"
              : undefined
          }
          className="flex items-center gap-1 shrink-0"
        >
          <Coins className="w-4 h-4" />
          {perMiner ? "Освободить" : "Собрать"}
        </Button>
      </div>

      {view === "info" && (
        <dl className="miner-info-stats miner-info-details">
          <dt>Модель</dt>
          <dd>#{miner.id} · тир {miner.tier}</dd>
          <dt>Базовый доход</dt>
          <dd>{formatOVKRate(miner.ovk_per_minute)}/мин</dd>
          <dt>Прокачка</dt>
          <dd>
            +{level} / +{MAX_UPGRADE_LEVEL} · доход +{getUpgradeBonusPercent(MINER_UPGRADE_INCOME, level)}%
          </dd>
          <dt>Следующий +</dt>
          <dd>
            {nextIncome !== null && levelCost !== null
              ? `${formatOVKRate(nextIncome)}/мин за ${formatOVK(levelCost)} OVK`
              : "Максимум · RGB"}
          </dd>
          <dt>Бонусы</dt>
          <dd>
            ×{incomeMultiplier.toFixed(2)} (декор/бусты)
          </dd>
          <dt>В час</dt>
          <dd>{formatOVKRate(income * 60)} OVK</dd>
          <dt>Цена</dt>
          <dd>{formatOVK(miner.price_ovk)} OVK</dd>
          <dt>Окупаемость</dt>
          <dd>{Number.isFinite(roi) ? formatDuration(roi) : "—"}</dd>
          <dt>OVK/мин на W</dt>
          <dd>{efficiency.toFixed(5)}</dd>
          <dt>Место</dt>
          <dd>{zone} · слот #{slot + 1}</dd>
          <dt>Куплен</dt>
          <dd>{new Date(userMiner.purchased_at).toLocaleDateString("ru-RU")}</dd>
          {miner.description && (
            <>
              <dt>Описание</dt>
              <dd>{miner.description}</dd>
            </>
          )}
        </dl>
      )}

      {view === "swap" && (
        <div className="miner-swap-list">
          {swapCandidates.length === 0 ? (
            <p className="miner-swap-empty">В инвентаре нет других майнеров</p>
          ) : (
            swapCandidates.map((um) => (
              <button
                key={um.id}
                type="button"
                className="miner-swap-item"
                disabled={isPending}
                onClick={() => onSwap(um.id)}
              >
                <span className={cn("inventory-item-tier !static", getTierColor(um.miner?.tier ?? 1))}>
                  T{um.miner?.tier ?? "?"}
                </span>
                <span className="truncate flex-1 text-left">{um.miner?.name ?? "Майнер"}</span>
                <span className="text-ovk-400">{formatOVKRate(getMinerIncome(um.miner, um.upgrade_level))}/м</span>
                <span className="text-yellow-400">{formatPower(um.miner?.power_watts ?? 0)}</span>
              </button>
            ))
          )}
        </div>
      )}

      {view === "sell" && (
        <MinerSellConfirm
          minerName={miner.name}
          amount={sellPrice}
          isSelling={isSelling}
          error={sellError}
          onConfirm={() => {
            if (!isSelling) onSell();
          }}
          onCancel={() => setView("main")}
        />
      )}

      {view === "main" && (
        <div className="miner-upgrade-hint flex flex-col gap-1">
          <span>
            <b className="text-px-yellow">Прокачка</b> — платно за OVK, +{level}/+{MAX_UPGRADE_LEVEL}
            {levelCost !== null
              ? canAffordLevel
                ? `, следующий уровень за ${formatOVK(levelCost)} OVK`
                : `, не хватает ${formatOVK(levelCost - balance)} OVK`
              : ", максимум достигнут"}
          </span>
          <span>
            <b className="text-px-purple">Слияние</b> —{" "}
            {!mergeTarget
              ? "это последняя модель линейки"
              : mergeReady
                ? `${MERGE_COUNT} копии → ${mergeTarget.name}. Готово: нажмите «Слияние», чтобы выбрать доноров и подтвердить`
                : `${MERGE_COUNT} копии → ${mergeTarget.name}. Нужно ещё ${mergePlan.missing} ${mergePlan.missing === 1 ? "копия" : "копии"} «${miner.name}» (${mergeWhere}). Учитываются копии в инвентаре и в слотах, кроме выбранного майнера`}
          </span>
        </div>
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
        <Button
          size="sm"
          variant="secondary"
          onClick={onRemove}
          isLoading={isPending}
          disabled={busy}
          className="flex items-center justify-center gap-1"
        >
          <PackageOpen className="w-4 h-4" />
          Убрать
        </Button>
        <Button
          size="sm"
          variant="purple"
          onClick={onMerge}
          disabled={!canMerge}
          title={
            !mergeTarget
              ? "Последняя модель линейки"
              : mergeReady
                ? `Слияние ${MERGE_COUNT} шт. → ${mergeTarget.name}`
                : `Нужно ещё ${mergePlan.missing}: копии в инвентаре или слотах`
          }
          className="flex items-center justify-center gap-1"
        >
          <ArrowUpCircle className="w-4 h-4 shrink-0" />
          <span className="truncate">{mergeTarget ? `Слияние ${mergeHave}/${MERGE_COUNT}` : "Макс. модель"}</span>
        </Button>
        <Button
          size="sm"
          variant={view === "swap" ? "primary" : "secondary"}
          onClick={() => toggle("swap")}
          disabled={busy}
          className="flex items-center justify-center gap-1"
        >
          <Repeat className="w-4 h-4" />
          Поменять
        </Button>
        <Button
          size="sm"
          variant={level >= MAX_UPGRADE_LEVEL ? "ghost" : "gold"}
          onClick={onLevelUp}
          disabled={!canLevelUp}
          isLoading={isLevelingUp}
          title={
            levelCost === null
              ? "Максимальная прокачка"
              : canAffordLevel
                ? `Прокачка до +${level + 1}: доход ${formatOVKRate(nextIncome ?? 0)}/мин`
                : `Не хватает ${formatOVK(levelCost - balance)} OVK`
          }
          className="miner-action-full flex items-center justify-center gap-1"
        >
          <ChevronsUp className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {levelCost !== null ? `Прокачать +${level + 1} · ${formatOVK(levelCost)}` : "Макс. +3 · RGB"}
          </span>
        </Button>
        {onPartsUpgrade && (
          <Button
            size="sm"
            variant="secondary"
            onClick={onPartsUpgrade}
            disabled={!canPartsUpgrade}
            isLoading={isLevelingUp}
            title={
              partsCost === null
                ? "Максимальная прокачка"
                : parts >= partsCost
                  ? `Прокачка до +${level + 1} за ${partsCost} деталей: доход ${formatOVKRate(levelIncome)} → ${formatOVKRate(nextIncome ?? 0)}/мин`
                  : `Нужно ${partsCost} деталей, у вас ${parts}`
            }
            className="miner-action-full flex items-center justify-center gap-1"
          >
            <ChevronsUp className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {partsCost !== null ? `Улучшить за детали · ${parts}/${partsCost}` : "Детали: максимум"}
            </span>
          </Button>
        )}
        <Button
          size="sm"
          variant={view === "sell" ? "danger" : "secondary"}
          onClick={() => toggle("sell")}
          disabled={busy}
          title={`Вернуть 50% цены: ${formatOVK(sellPrice)} OVK`}
          className="miner-action-half flex items-center justify-center gap-1"
        >
          <BadgeDollarSign className="w-4 h-4 shrink-0" />
          <span className="truncate">Продать +{formatOVK(sellPrice)}</span>
        </Button>
        <Button
          size="sm"
          variant={isMoving ? "primary" : "ghost"}
          onClick={onMove}
          disabled={busy}
          className="miner-action-half flex items-center justify-center gap-1"
        >
          <Move className="w-4 h-4" />
          {isMoving ? "Выберите слот…" : "Переместить"}
        </Button>
      </div>
    </div>
  );
}
