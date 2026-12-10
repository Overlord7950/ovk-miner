"use client";

import { useEffect, useState } from "react";
import { Crown, Cpu, Loader2, Star, X, Zap } from "lucide-react";
import { getPlayerCard, type IPlayerCard } from "@/actions/systems";
import { MinerVisual, getRarityLabel, resolveRarity } from "@/components/miners/MinerVisual";
import { cn, formatOVK, formatOVKRate, formatPower } from "@/lib/utils";
import { VipBadge } from "@/components/donate/PixelIcons";
import { isVipActive } from "@/lib/donate/catalog";
import { getRoomInfo } from "@/lib/game/rooms";

interface PlayerCardModalProps {
  rank: number;
  onClose: () => void;
}

export function PlayerCardModal({ rank, onClose }: PlayerCardModalProps) {
  const [card, setCard] = useState<IPlayerCard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setCard(null);
    setError(null);
    getPlayerCard(rank)
      .then((res) => {
        if (!alive) return;
        if (res.data) setCard(res.data);
        else setError(res.error ?? "Не удалось загрузить");
      })
      .catch(() => alive && setError("Ошибка соединения"));
    return () => {
      alive = false;
    };
  }, [rank]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="pcard-backdrop" onClick={onClose} role="presentation">
      <div className={cn("px-panel pcard", card && isVipActive(card.vipUntil) && "pcard-vip")} role="dialog" aria-label="Карточка игрока" onClick={(e) => e.stopPropagation()}>
        <div className="px-panel-head">
          <span className="px-title text-[10px] flex items-center gap-2">
            <Crown className="w-4 h-4 text-px-yellow" /> Игрок #{rank}
          </span>
          <button type="button" onClick={onClose} className="miner-info-close" aria-label="Закрыть">
            <X className="w-4 h-4" />
          </button>
        </div>
        {!card && !error && (
          <div className="p-6 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        )}
        {error && <p className="p-4 text-xs text-px-red">{error}</p>}
        {card && (
          <div className="p-4 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="pcard-avatar">
                {card.bestMinerId ? (
                  <MinerVisual minerId={card.bestMinerId} tier={Math.ceil(card.bestMinerId / 10)} rarity={card.bestMinerRarity} size="md" isActive />
                ) : (
                  <Cpu className="w-6 h-6" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-px-text truncate">
                  {card.username}
                  {card.isMe && <span className="px-label ml-2">это вы</span>}
                  <VipBadge vipUntil={card.vipUntil} className="ml-2" />
                </div>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className="font-pixel text-[9px] text-px-yellow">LV {card.level}</span>
                  {card.prestige > 0 && (
                    <span className={cn("pcard-prestige")} title="Миграций дата-центра">
                      <Star className="w-3 h-3" /> P{card.prestige}
                    </span>
                  )}
                  <span className="px-label">{formatOVK(card.exp)} EXP</span>
                </div>
              </div>
            </div>
            <dl className="miner-info-stats miner-info-grid">
              <dt>Добыча</dt>
              <dd className="text-ovk-400 flex items-center gap-1">
                <Zap className="w-3 h-3" /> {formatOVKRate(card.rate)} OVK/мин
              </dd>
              <dt>Майнеры</dt>
              <dd>
                {card.minersPlaced} работают · {card.minersTotal} всего
              </dd>
              <dt>Лучший</dt>
              <dd>
                {card.bestMinerName
                  ? `#${card.bestMinerId} ${card.bestMinerName} · ${getRarityLabel(resolveRarity(card.bestMinerId ?? 1, card.bestMinerRarity))}`
                  : "—"}
              </dd>
              <dt>Комнаты</dt>
              <dd>
                {card.rooms}/3 · сейчас: {getRoomInfo(card.currentRoom).name}
              </dd>
              <dt>Мощность</dt>
              <dd className="text-yellow-400">{formatPower(card.powerWatts)}</dd>
              <dt>Призы топ-10</dt>
              <dd>{card.awards > 0 ? `${card.awards} раз` : "—"}</dd>
              <dt>В игре с</dt>
              <dd>{card.joinedAt ? new Date(card.joinedAt).toLocaleDateString("ru-RU") : "—"}</dd>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
