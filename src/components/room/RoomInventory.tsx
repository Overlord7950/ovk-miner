"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { formatOVK, formatOVKRate, formatPower, getTierColor } from "@/lib/utils";
import type { UserMiner, Miner } from "@/types/game";
import { mergeMiners } from "@/actions/inventory";
import { useGame } from "@/context/GameContext";
import { MinerVisual } from "@/components/miners/MinerVisual";
import { Package, Loader2, ArrowRight, X, Combine, ZapOff, AlertTriangle, BadgeDollarSign } from "lucide-react";
import { getMinerSellPrice } from "@/lib/game/economy";
import { MinerSellConfirm } from "./MinerSellConfirm";
import { UpgradeBadge } from "@/components/miners/UpgradeBadge";
import { getUserMinerIncome } from "@/lib/game/upgrades";
import { Button } from "@/components/ui/Button";
import { getMergeOptions, MERGE_COUNT } from "@/lib/game/merge";
import { getFreeSlots, getRoomActiveSlots, previewPlacementPower } from "@/lib/game/placement";
import { useSfx } from "@/hooks/useSfx";
import { useMinerPlacement, type TMinerPlacement } from "@/hooks/useMinerPlacement";
import { MINER_DRAG_TYPE } from "./MinerSlot2D";
import { countCopies, type TInventoryFilter, type TInventorySort } from "@/lib/game/systems";

const SORT_OPTIONS: { key: TInventorySort; label: string }[] = [
  { key: "income", label: "Доход" },
  { key: "tier", label: "Тир" },
  { key: "level", label: "Прокачка" },
  { key: "power", label: "W" },
  { key: "id", label: "№" },
];

const FILTER_OPTIONS: { key: TInventoryFilter; label: string }[] = [
  { key: "all", label: "Все" },
  { key: "mergeable", label: "Слияние 3/3" },
  { key: "upgradable", label: "Можно +" },
  { key: "rgb", label: "RGB" },
];

interface RoomInventoryProps {
  selectedSlot: number | null;
  onPlaced: () => void;
  onCancel: () => void;
  placement?: TMinerPlacement;
  armedId?: string | null;
  onArm?: (userMinerId: string | null) => void;
  onDragStartMiner?: (userMinerId: string) => void;
  onDragEndMiner?: () => void;
}

export function RoomInventory({
  selectedSlot,
  onPlaced,
  onCancel,
  placement: externalPlacement,
  armedId = null,
  onArm,
  onDragStartMiner,
  onDragEndMiner,
}: RoomInventoryProps) {
  const { stats, miners, userMiners, profile, refreshMiners, sellUserMiner } = useGame();
  const [sellOpen, setSellOpen] = useState(false);
  const [selling, setSelling] = useState(false);
  const [sellMessage, setSellMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setSellOpen(false);
  }, [armedId]);
  const ownPlacement = useMinerPlacement();
  const placement = externalPlacement ?? ownPlacement;
  const [mergingId, setMergingId] = useState<number | null>(null);
  const [mergeMessage, setMergeMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [sortBy, setSortBy] = useState<TInventorySort>("income");
  const [filterBy, setFilterBy] = useState<TInventoryFilter>("all");
  const sfx = useSfx();

  if (!stats || !profile) return null;

  const inventoryMiners = stats.inventoryMiners || [];
  const mergeOptions = getMergeOptions(inventoryMiners, miners);
  const copies = countCopies(userMiners);
  const filterCounts: Record<TInventoryFilter, number> = {
    all: inventoryMiners.length,
    mergeable: inventoryMiners.filter((um) => (copies.get(um.miner_id) ?? 0) >= MERGE_COUNT).length,
    upgradable: inventoryMiners.filter((um) => Number(um.upgrade_level ?? 0) < 3).length,
    rgb: inventoryMiners.filter((um) => Number(um.upgrade_level ?? 0) >= 3).length,
  };
  const visibleMiners = inventoryMiners
    .filter((um) => {
      const lvl = Number(um.upgrade_level ?? 0);
      if (filterBy === "mergeable") return (copies.get(um.miner_id) ?? 0) >= MERGE_COUNT;
      if (filterBy === "upgradable") return lvl < 3;
      if (filterBy === "rgb") return lvl >= 3;
      return true;
    })
    .sort((a, b) => {
      const ma = a.miner as Miner | undefined;
      const mb = b.miner as Miner | undefined;
      switch (sortBy) {
        case "income":
          return getUserMinerIncome(b, mb) - getUserMinerIncome(a, ma);
        case "tier":
          return (mb?.tier ?? 0) - (ma?.tier ?? 0) || (mb?.id ?? 0) - (ma?.id ?? 0);
        case "level":
          return Number(b.upgrade_level ?? 0) - Number(a.upgrade_level ?? 0);
        case "power":
          return (ma?.power_watts ?? 0) - (mb?.power_watts ?? 0);
        default:
          return (ma?.id ?? 0) - (mb?.id ?? 0);
      }
    });
  const freeSlots = getFreeSlots(userMiners, getRoomActiveSlots(profile, profile?.current_room ?? 1));
  const previewSlot = selectedSlot ?? freeSlots[0] ?? null;
  const placingId = placement.pendingId;

  const handlePlace = async (userMiner: UserMiner) => {
    if (placingId) return;

    if (selectedSlot === null) {
      if (onArm) {
        sfx("click");
        onArm(armedId === userMiner.id ? null : userMiner.id);
      }
      return;
    }

    const ok = await placement.place(userMiner.id, selectedSlot);
    if (ok) onPlaced();
  };

  const handleMerge = async (minerId: number) => {
    if (mergingId !== null) return;
    setMergingId(minerId);
    setMergeMessage(null);
    try {
      const result = await mergeMiners(minerId);
      if (result.success) {
        sfx("merge");
        await refreshMiners();
        const target = miners.find((m) => m.id === minerId + 10);
        setMergeMessage({ ok: true, text: `Получен ${target?.name ?? "новый майнер"}!` });
      } else {
        sfx("error");
        setMergeMessage({ ok: false, text: result.message });
      }
    } catch (err) {
      console.error("Error merging miners:", err);
      setMergeMessage({ ok: false, text: "Ошибка соединения" });
    } finally {
      setMergingId(null);
    }
  };

  const isSelecting = selectedSlot !== null;
  const canPick = isSelecting || Boolean(onArm);
  const armedMiner = armedId ? inventoryMiners.find((um) => um.id === armedId) : undefined;
  const armedSellPrice = armedMiner?.miner ? getMinerSellPrice(armedMiner.miner.price_ovk) : 0;

  const handleSell = async () => {
    if (!armedMiner || selling) return;
    setSelling(true);
    setSellMessage(null);
    try {
      const result = await sellUserMiner(armedMiner.id);
      if (result.success) {
        sfx("buy");
        setSellOpen(false);
        onArm?.(null);
        setSellMessage({ ok: true, text: result.message });
      } else {
        sfx("error");
        setSellMessage({ ok: false, text: result.message });
      }
    } finally {
      setSelling(false);
    }
  };

  const subtitle = inventoryMiners.length === 0
    ? "Пусто — купите в магазине"
    : freeSlots.length === 0 && !isSelecting
      ? `${inventoryMiners.length} майнер(ов) · нет свободных слотов`
      : armedMiner
        ? "Нажмите на подсвеченный слот в комнате"
        : onArm
          ? `${inventoryMiners.length} майнер(ов) · нажмите или перетащите в слот`
          : `${inventoryMiners.length} майнер(ов)`;

  return (
    <div className={cn(
      "mt-4 rounded-2xl border-2 overflow-hidden transition-all duration-300",
      isSelecting
        ? "border-ovk-500/50 bg-gradient-to-r from-ovk-500/10 via-dark-card to-ovk-500/10"
        : "border-dark-border bg-dark-card"
    )}>
      <div className="p-3 md:p-4 border-b border-dark-border flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={cn(
            "w-10 h-10 rounded-xl flex items-center justify-center transition-all",
            isSelecting
              ? "bg-ovk-500/20 border border-ovk-500/30"
              : "bg-purple-500/20 border border-purple-500/30"
          )}>
            <Package className={cn(
              "w-5 h-5",
              isSelecting ? "text-ovk-400" : "text-purple-400"
            )} />
          </div>
          <div>
            <h3 className="font-bold text-sm md:text-base">
              {isSelecting
                ? `Выберите майнер для слота #${selectedSlot! + 1}`
                : armedMiner
                  ? `Установка: ${armedMiner.miner?.name ?? "майнер"}`
                  : "Инвентарь"}
            </h3>
            <p className="text-xs text-dark-muted">{subtitle}</p>
          </div>
        </div>

        {(isSelecting || armedMiner) && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              if (armedMiner) onArm?.(null);
              if (isSelecting) onCancel();
            }}
            className="flex items-center gap-1"
          >
            <X className="w-4 h-4" />
            <span className="hidden md:inline">Отмена</span>
          </Button>
        )}
      </div>

      {!isSelecting && (armedMiner || sellMessage) && (
        <div className="inventory-sell-bar">
          {sellMessage && !sellOpen && (
            <div className={cn("text-xs mb-2", sellMessage.ok ? "text-px-green" : "text-px-red")} role="status">
              {sellMessage.text}
            </div>
          )}
          {armedMiner && !sellOpen && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setSellMessage(null);
                setSellOpen(true);
              }}
              className="flex items-center gap-1"
            >
              <BadgeDollarSign className="w-4 h-4" />
              Продать «{armedMiner.miner?.name ?? "майнер"}» +{formatOVK(armedSellPrice)}
            </Button>
          )}
          {armedMiner && sellOpen && (
            <MinerSellConfirm
              minerName={armedMiner.miner?.name ?? "Майнер"}
              amount={armedSellPrice}
              isSelling={selling}
              error={sellMessage && !sellMessage.ok ? sellMessage.text : null}
              onConfirm={() => void handleSell()}
              onCancel={() => setSellOpen(false)}
            />
          )}
        </div>
      )}

      {!isSelecting && (mergeOptions.length > 0 || mergeMessage) && (
        <div className="merge-panel">
          <div className="flex items-center gap-2 mb-2">
            <Combine className="w-4 h-4 text-px-purple" />
            <span className="px-label !text-px-purple">
              Слияние: {MERGE_COUNT} одинаковых → +1 тир
            </span>
          </div>
          {mergeMessage && (
            <div className={cn("merge-message", mergeMessage.ok ? "text-px-green" : "text-px-red")}>
              {mergeMessage.text}
            </div>
          )}
          <div className="flex flex-col gap-2">
            {mergeOptions.map(({ miner, target, count }) => (
              <div key={miner.id} className="merge-row">
                <div className="merge-side">
                  <MinerVisual minerId={miner.id} tier={miner.tier} imageUrl={miner.image_url} rarity={miner.rarity} size="sm" />
                  <span className="merge-count">×{MERGE_COUNT}</span>
                </div>
                <ArrowRight className="w-4 h-4 text-dark-muted flex-shrink-0" />
                <div className="merge-side">
                  <MinerVisual minerId={target.id} tier={target.tier} imageUrl={target.image_url} rarity={target.rarity} size="sm" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold truncate">{target.name}</div>
                  <div className="text-[10px] text-dark-muted">
                    <span className="text-ovk-400">{formatOVKRate(target.ovk_per_minute)}/мин</span>
                    {" · "}
                    <span className="text-yellow-400">{formatPower(target.power_watts)}</span>
                    {" · есть "}
                    {count}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="purple"
                  onClick={() => handleMerge(miner.id)}
                  isLoading={mergingId === miner.id}
                  disabled={mergingId !== null}
                >
                  Слить
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {inventoryMiners.length > 0 && (
        <div className="inv-filters">
          <div className="inv-filter-group">
            {FILTER_OPTIONS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={cn("inv-chip", filterBy === f.key && "inv-chip-on", f.key === "mergeable" && filterCounts.mergeable > 0 && "inv-chip-hot")}
                onClick={() => setFilterBy(f.key)}
              >
                {f.label} · {filterCounts[f.key]}
              </button>
            ))}
          </div>
          <div className="inv-filter-group">
            {SORT_OPTIONS.map((o) => (
              <button
                key={o.key}
                type="button"
                className={cn("inv-chip", sortBy === o.key && "inv-chip-on")}
                onClick={() => setSortBy(o.key)}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {inventoryMiners.length > 0 && visibleMiners.length === 0 && (
        <p className="px-3 pb-3 text-xs text-dark-muted">Под фильтр ничего не подходит</p>
      )}

      {inventoryMiners.length > 0 ? (
        <div className="p-3 md:p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 md:gap-3 max-h-[300px] overflow-y-auto scrollbar-hide">
          {visibleMiners.map((userMiner) => {
            const miner = userMiner.miner as Miner;
            if (!miner) return null;
            const isPlacing = placingId === userMiner.id;
            const isArmed = armedId === userMiner.id;
            const preview = previewSlot !== null
              ? previewPlacementPower(userMiners, miners, stats.availablePowerWatts, userMiner.id, previewSlot)
              : null;
            const draggable = Boolean(onDragStartMiner) && freeSlots.length > 0 && !placingId;

            return (
              <button
                key={userMiner.id}
                type="button"
                onClick={() => handlePlace(userMiner)}
                disabled={!canPick || isPlacing}
                draggable={draggable}
                onDragStart={(e) => {
                  e.dataTransfer.setData(MINER_DRAG_TYPE, userMiner.id);
                  e.dataTransfer.effectAllowed = "move";
                  onDragStartMiner?.(userMiner.id);
                }}
                onDragEnd={() => onDragEndMiner?.()}
                aria-pressed={isArmed}
                className={cn(
                  "inventory-item-2d group",
                  (isSelecting || isArmed) && "inventory-item-2d-active",
                  isArmed && "inventory-item-armed",
                  isPlacing && "inventory-item-2d-placing"
                )}
              >
                {preview && !preview.willBePowered && (
                  <span className="inventory-item-warn text-px-red" title="Не хватит мощности генераторов — майнер будет отключён">
                    <ZapOff className="w-3 h-3" />
                  </span>
                )}
                {preview && preview.willBePowered && preview.unpoweredIds.length > 0 && (
                  <span
                    className="inventory-item-warn text-yellow-400"
                    title={`Установка в слот #${previewSlot! + 1} отключит майнеров: ${preview.unpoweredIds.length}`}
                  >
                    <AlertTriangle className="w-3 h-3" />
                  </span>
                )}
                <div className={cn(
                  "inventory-item-tier",
                  getTierColor(miner.tier)
                )}>
                  T{miner.tier}
                </div>

                <div className="inventory-item-visual">
                  <MinerVisual
                    minerId={miner.id}
                    tier={miner.tier}
                    imageUrl={miner.image_url}
                    rarity={miner.rarity}
                    upgradeLevel={userMiner.upgrade_level}
                    isActive={false}
                    size="sm"
                  />
                </div>

                <div className="inventory-item-name">
                  {miner.name}
                  <UpgradeBadge level={userMiner.upgrade_level} className="ml-1" />
                </div>

                <div className="inventory-item-stats">
                  <span className="text-ovk-400">{formatOVKRate(getUserMinerIncome(userMiner, miner))}</span>
                  <span className="text-yellow-400">{formatPower(miner.power_watts)}</span>
                </div>

                {isSelecting && (
                  <div className={cn(
                    "inventory-item-action",
                    "opacity-0 group-hover:opacity-100"
                  )}>
                    {isPlacing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <ArrowRight className="w-4 h-4" />
                        <span>Установить</span>
                      </>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="p-8 text-center text-dark-muted">
          <Package className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm">Инвентарь пуст</p>
          <p className="text-xs mt-1">Купите майнеры в магазине</p>
        </div>
      )}
    </div>
  );
}
