"use client";

import { useEffect } from "react";
import { Coins, Gem, Lock, Star, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatOVK } from "@/lib/utils";
import { canUnlockRoomWith, getRoomInfo, type TRoomUnlockMethod } from "@/lib/game/rooms";

interface RoomUnlockDialogProps {
  room: number;
  level: number;
  balance: number;
  gems: number;
  room2: boolean;
  room3: boolean;
  busy: TRoomUnlockMethod | null;
  error: string | null;
  onUnlock: (method: TRoomUnlockMethod) => void;
  onClose: () => void;
}

export function RoomUnlockDialog({
  room,
  level,
  balance,
  gems,
  room2,
  room3,
  busy,
  error,
  onUnlock,
  onClose,
}: RoomUnlockDialogProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const info = getRoomInfo(room);
  const state = { level, balance, gems, room2, room3 };
  const needPrev = room === 3 && !room2;
  const options: { method: TRoomUnlockMethod; icon: JSX.Element; title: string; hint: string }[] = [
    {
      method: "level",
      icon: <Star className="w-4 h-4 text-px-yellow" />,
      title: `Уровень ${info.level}`,
      hint: level >= info.level ? "Бесплатно — уровень достигнут" : `Ваш уровень ${level} из ${info.level}`,
    },
    {
      method: "ovk",
      icon: <Coins className="w-4 h-4 text-px-green" />,
      title: `${formatOVK(info.ovk)} OVK`,
      hint: balance >= info.ovk ? "Списать с баланса" : `Не хватает ${formatOVK(info.ovk - balance)} OVK`,
    },
    {
      method: "gems",
      icon: <Gem className="w-4 h-4 text-px-cyan" />,
      title: `${info.gems} Gems`,
      hint: gems >= info.gems ? "Списать Gems" : `Не хватает ${info.gems - gems} Gems`,
    },
  ];

  return (
    <div className="merge-overlay" role="presentation" onClick={() => !busy && onClose()}>
      <div
        className="px-panel merge-dialog room-unlock"
        role="dialog"
        aria-modal="true"
        aria-label={`Открыть комнату ${room}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-panel-head">
          <div className="flex items-center gap-2 min-w-0">
            <Lock className="w-4 h-4 text-px-yellow" />
            <span className="px-title text-[9px] truncate">
              Комната {room} · {info.name}
            </span>
          </div>
          <button type="button" className="miner-info-close" onClick={onClose} disabled={Boolean(busy)} aria-label="Закрыть">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 flex flex-col gap-2">
          <div className={`room-unlock-preview room-theme-${info.theme}`} aria-hidden="true" />
          <p className="text-[11px] text-px-muted">
            Новая комната со своим оформлением. Стеллажи, майнеры и декор переносятся вместе с вами, бонус декора считается для всей фермы.
          </p>
          {needPrev && <p className="merge-warn">Сначала откройте комнату 2.</p>}
          {options.map((o) => {
            const ok = !needPrev && canUnlockRoomWith(room, o.method, state);
            return (
              <button
                key={o.method}
                type="button"
                className="room-unlock-option"
                disabled={!ok || Boolean(busy)}
                onClick={() => onUnlock(o.method)}
              >
                {o.icon}
                <span className="flex-1 min-w-0 text-left">
                  <span className="block text-[12px] font-bold text-px-text">{o.title}</span>
                  <span className="block px-label">{o.hint}</span>
                </span>
                <span className="px-label">{busy === o.method ? "…" : ok ? "Открыть" : "—"}</span>
              </button>
            );
          })}
          {error && <p className="text-xs text-px-red">{error}</p>}
          <Button size="sm" variant="secondary" onClick={onClose} disabled={Boolean(busy)}>
            Закрыть
          </Button>
        </div>
      </div>
    </div>
  );
}
