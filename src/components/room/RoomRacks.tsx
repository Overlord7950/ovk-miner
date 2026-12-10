"use client";

import { useState } from "react";
import { Plus, ShoppingCart, X, Server } from "lucide-react";
import { useGame } from "@/context/GameContext";
import { useSfx } from "@/hooks/useSfx";
import { buyRack } from "@/actions/miners";
import { getRackCost } from "@/lib/game/economy";
import {
  MAX_RACKS,
  SLOTS_PER_RACK,
  getRackColumns,
  getRoomRackCost,
  getRoomRackRanges,
  type IRackSlotRange,
} from "@/lib/game/placement";
import { cn, formatOVK } from "@/lib/utils";
import type { RackItem } from "@/types/game";
import { SceneSlot, type ISlotScene } from "./SceneSlot";
import { resolveRarity } from "@/components/miners/MinerVisual";
import { SpriteImage } from "@/components/ui/SpriteImage";

interface RoomRacksProps {
  scene: ISlotScene;
  blockFloat: { key: number; text: string } | null;
  onNotify: (ok: boolean, text: string) => void;
  room: number;
}

interface IRackOffer {
  key: string;
  id: number | null;
  name: string;
  capacity: number;
  price: number;
  imageUrl: string | null;
}

function SceneRack({
  range,
  item,
  scene,
  blockFloat,
  prestige,
}: {
  range: IRackSlotRange;
  item: RackItem | undefined;
  scene: ISlotScene;
  blockFloat: { key: number; text: string } | null;
  prestige: number;
}) {
  const cols = getRackColumns(range.cap);
  const rows = Math.ceil(range.cap / cols);
  const slots = Array.from({ length: range.cap }, (_, i) => range.start + i);
  const used = slots.filter((s) => scene.slotMiners.has(s)).length;
  const isPrestigeRack = range.index === 0 && prestige > 0;
  const label = isPrestigeRack ? `DC · P${prestige}` : range.index === 0 ? "MINERS" : item?.name ?? `RACK #${range.index + 1}`;
  const full = used >= range.cap;
  const rarities = new Set(
    slots
      .map((s) => scene.slotMiners.get(s)?.miner)
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .map((m) => resolveRarity(m.id, m.rarity))
  );
  const bonus = full ? (rarities.size === 1 ? 5 : 3) : 0;
  const imageUrl = item?.image_url ?? null;

  return (
    <div
      className={cn("rc-shelf rc-scene-rack", cols > 2 && "rc-scene-rack-wide", isPrestigeRack && "rc-rack-prestige", full && "rc-rack-full")}
      title={full ? `Стеллаж заполнен: +${bonus}% к скорости буферов${bonus === 5 ? " (сет одной редкости)" : ""}` : `Заполните стеллаж (${used}/${range.cap}) для бонуса +3%`}
      data-rows={rows}
    >
      <div
        className={cn("rc-shelf-frame", imageUrl && "rc-rack-skinned")}
        style={imageUrl ? { backgroundImage: `url("${imageUrl}")` } : undefined}
      >
        <div className="rc-shelf-post rc-post-l" />
        <div className="rc-shelf-post rc-post-r" />

        <div className="rc-shelf-top">
          <span className="rc-shelf-label" title={label}>{label}</span>
          <div className={cn("rc-shelf-led", used > 0 && "rc-led-on")} />
        </div>

        <div className="rc-shelf-tiers">
          {Array.from({ length: rows }, (_, row) => (
            <div key={row} className="rc-tier">
              <div className="rc-tier-board" />
              <div className="rc-tier-slots">
                {slots.slice(row * cols, row * cols + cols).map((slotIndex) => (
                  <div key={slotIndex} className="rc-tier-slot">
                    <SceneSlot scene={scene} slotIndex={slotIndex} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="rc-shelf-base" />
      </div>
      <div className={cn("rc-shelf-count", full && "rc-shelf-count-bonus")}>
        {used}/{range.cap}{bonus > 0 ? ` +${bonus}%` : ""}
      </div>
      {blockFloat && (
        <span key={blockFloat.key} className="ovk-float ovk-float-block">
          {blockFloat.text}
        </span>
      )}
    </div>
  );
}

export function RoomRacks({ scene, blockFloat, onNotify, room }: RoomRacksProps) {
  const { profile, rackCatalog, updateProfile, refreshProfile, runBalanceOp, systems } = useGame();
  const sfx = useSfx();
  const [shopOpen, setShopOpen] = useState(false);
  const [buyingKey, setBuyingKey] = useState<string | null>(null);

  if (!profile) return null;

  const ranges = getRoomRackRanges(profile, room);
  const owned = ranges.length;
  const canBuyMore = owned < MAX_RACKS;
  const standardCost = room === 1 ? getRackCost(owned) : getRoomRackCost(room, owned);

  const offers: IRackOffer[] = [
    ...(standardCost !== null
      ? [
          {
            key: "standard",
            id: null,
            name: "Стандартный стеллаж",
            capacity: SLOTS_PER_RACK,
            price: standardCost,
            imageUrl: null,
          },
        ]
      : []),
    ...rackCatalog.filter((r) => r.is_active !== false).map((r) => ({
      key: `rack-${r.id}`,
      id: r.id,
      name: r.name,
      capacity: r.capacity,
      price: r.price_ovk,
      imageUrl: r.image_url ?? null,
    })),
  ];

  const handleBuy = async (offer: IRackOffer) => {
    if (buyingKey || !canBuyMore || profile.balance_ovk < offer.price) return;
    setBuyingKey(offer.key);
    try {
      const result = await runBalanceOp(() => buyRack(offer.id, room));
      if (result.success && "newRacks" in result && result.newRacks !== undefined) {
        sfx("buy");
        if (room === 1) {
          updateProfile({
            rack_count: result.newRacks,
            office_slots: result.newSlots ?? profile.office_slots,
            rack_layout: result.newLayout ?? profile.rack_layout,
          });
        } else if (room === 2) {
          updateProfile({ rack_count_2: result.newRacks, rack_layout_2: result.newLayout ?? profile.rack_layout_2 });
        } else {
          updateProfile({ rack_count_3: result.newRacks, rack_layout_3: result.newLayout ?? profile.rack_layout_3 });
        }
        onNotify(true, result.message);
        setShopOpen(false);
      } else {
        sfx("error");
        onNotify(false, result.message);
        await refreshProfile();
      }
    } catch {
      sfx("error");
      onNotify(false, "Ошибка соединения");
    } finally {
      setBuyingKey(null);
    }
  };

  return (
    <>
      <div className="rc-racks-row">
        {owned === 0 && (
          <div className="rc-room-empty">Комната пуста — купите первый стеллаж</div>
        )}
        {ranges.map((range) => (
          <SceneRack
            key={range.index}
            range={range}
            item={range.id !== null ? rackCatalog.find((r) => r.id === range.id) : undefined}
            scene={scene}
            blockFloat={range.index === 0 ? blockFloat : null}
            prestige={systems.prestigeLevel}
          />
        ))}

        {canBuyMore && (
          <button
            type="button"
            className="rc-rack-ghost"
            onClick={(e) => {
              e.stopPropagation();
              sfx("click");
              setShopOpen((v) => !v);
            }}
            aria-label="Добавить стеллаж"
          >
            <Plus className="w-4 h-4" />
            <span>Стеллаж</span>
            <span className="rc-rack-ghost-count">
              {owned}/{MAX_RACKS}
            </span>
          </button>
        )}
      </div>

      {shopOpen && canBuyMore && (
        <div className="rc-rack-shop" role="dialog" aria-label="Покупка стеллажа" onClick={(e) => e.stopPropagation()}>
          <div className="rc-rack-shop-head">
            <Server className="w-3 h-3" />
            <span>Новый стеллаж #{owned + 1}</span>
            <button type="button" className="rc-rack-shop-close" onClick={() => setShopOpen(false)} aria-label="Закрыть">
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="rc-rack-shop-list">
            {offers.map((offer) => {
              const canAfford = profile.balance_ovk >= offer.price;
              const isBusy = buyingKey === offer.key;
              return (
                <div key={offer.key} className="rc-rack-offer">
                  <div className="rc-rack-offer-icon">
                    {offer.imageUrl ? (
                      <SpriteImage src={offer.imageUrl} sheet="off" fallback={<div className="px-rack-mini px-rack-mini-owned" />} />
                    ) : (
                      <div className="px-rack-mini px-rack-mini-owned" />
                    )}
                  </div>
                  <div className="rc-rack-offer-info">
                    <span className="rc-rack-offer-name">{offer.name}</span>
                    <span className="rc-rack-offer-cap">+{offer.capacity} мест</span>
                  </div>
                  <button
                    type="button"
                    className={cn("px-btn px-btn-sm", canAfford ? "px-btn-gold" : "px-btn-secondary")}
                    disabled={!canAfford || !!buyingKey}
                    onClick={() => void handleBuy(offer)}
                  >
                    <ShoppingCart className="w-3 h-3" />
                    {isBusy ? "..." : `${formatOVK(offer.price)}`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
