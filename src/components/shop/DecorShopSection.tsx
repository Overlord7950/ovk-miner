"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useGame } from "@/context/GameContext";
import { buyDecor, setDecorEquipped } from "@/actions/decor";

import { DECOR_KINDS, DECOR_KIND_LABELS, getDecorRoom } from "@/lib/game/decor";
import { MAX_DECOR_PERCENT } from "@/lib/game/economy";
import { formatOVK, cn } from "@/lib/utils";
import { useSfx } from "@/hooks/useSfx";
import { Sparkles, Check, ShoppingCart } from "lucide-react";
import type { DecorItem, UserDecor } from "@/types/game";
import { SpriteImage } from "@/components/ui/SpriteImage";

export function DecorShopSection() {
  const { profile, stats, decorCatalog, userDecor, setUserDecor, runBalanceOp, refreshDecor } = useGame();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const sfx = useSfx();

  if (!profile) return null;

  const owned = new Map(userDecor.map((ud) => [ud.decor_key, ud]));
  const room = Math.min(3, Math.max(1, Number(profile.current_room ?? 1)));
  const inRoom = (ud: UserDecor) => ud.equipped && getDecorRoom(ud) === room;

  const handleBuy = async (item: DecorItem) => {
    if (busyKey || owned.has(item.key)) return;
    setBusyKey(item.key);
    setMessage(null);
    try {
      const result = await runBalanceOp(() => buyDecor(item.key));
      if (result.success) {
        sfx("buy");
        setUserDecor((prev) => {
          const sameKind = new Set(
            decorCatalog.filter((d) => d.kind === item.kind).map((d) => d.key)
          );
          return [
            ...prev.map((ud) => (sameKind.has(ud.decor_key) && inRoom(ud) ? { ...ud, equipped: false, room_index: null } : ud)),
            {
              user_id: profile.id,
              decor_key: item.key,
              equipped: true,
              room_index: room,
              purchased_at: new Date().toISOString(),
            },
          ];
        });
        setMessage({ ok: true, text: `${item.name}: куплено и установлено в комнате ${room}` });
        void refreshDecor();
      } else {
        sfx("error");
        setMessage({ ok: false, text: result.message });
        void refreshDecor();
      }
    } catch {
      sfx("error");
      setMessage({ ok: false, text: "Ошибка соединения" });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggle = async (item: DecorItem, equip: boolean) => {
    if (busyKey) return;
    setBusyKey(item.key);
    setMessage(null);
    try {
      const result = await setDecorEquipped(item.key, equip, room);
      if (result.success) {
        sfx(equip ? "equip" : "click");
        const sameKind = new Set(
          decorCatalog.filter((d) => d.kind === item.kind).map((d) => d.key)
        );
        setUserDecor((prev) =>
          prev.map((ud) => {
            if (ud.decor_key === item.key) return { ...ud, equipped: equip, room_index: equip ? room : null };
            if (equip && sameKind.has(ud.decor_key) && inRoom(ud)) return { ...ud, equipped: false, room_index: null };
            return ud;
          })
        );
      } else {
        sfx("error");
        setMessage({ ok: false, text: result.message });
      }
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="px-panel p-3 flex items-center gap-3">
        <span className="px-icon" style={{ "--px-icon": "var(--px-purple)" } as React.CSSProperties}>
          <Sparkles className="w-4 h-4" />
        </span>
        <div className="flex-1">
          <div className="px-label">Бонус декора всех комнат · ставите в комнату {room}</div>
          <div className="px-value" style={{ "--px-value": "var(--px-purple)" } as React.CSSProperties}>
            +{(stats?.decorPercent ?? 0).toFixed(1)}% / {MAX_DECOR_PERCENT}%
          </div>
        </div>
        <p className="hidden md:block text-[11px] text-dark-muted max-w-xs">
          В комнате работает по одному предмету каждого типа. Бонус суммируется.
        </p>
      </div>

      {message && (
        <div className={cn("px-panel p-3 text-xs", message.ok ? "text-px-green" : "text-px-red")}>
          {message.text}
        </div>
      )}

      {DECOR_KINDS.map((kind) => {
        const items = decorCatalog.filter((d) => d.kind === kind && (d.is_active !== false || owned.has(d.key)));
        if (items.length === 0) return null;
        return (
          <section key={kind}>
            <h3 className="px-title text-[10px] mb-2">{DECOR_KIND_LABELS[kind]}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {items.map((item) => {
                const own = owned.get(item.key);
                const canAfford = profile.balance_ovk >= item.price_ovk;
                const isBusy = busyKey === item.key;
                return (
                  <div key={item.key} className={cn("px-panel decor-card", own?.equipped && "decor-card-on")}>
                    {item.image_url ? (
                      <div className="decor-preview decor-preview-sprite">
                        <SpriteImage src={item.image_url} alt={item.name} sheet="off" />
                      </div>
                    ) : (
                      <div className={`decor-preview decor-preview-${item.kind} dcp-${item.key}`} />
                    )}
                    <div className="p-3 flex-1 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-sm">{item.name}</div>
                        <span className="px-badge" style={{ background: "var(--px-purple-dk)" }}>
                          +{item.bonus_percent}%
                        </span>
                      </div>
                      {item.description && (
                        <p className="text-[11px] text-dark-muted">{item.description}</p>
                      )}
                      <div className="mt-auto">
                        {!own ? (
                          <Button
                            size="sm"
                            variant={canAfford ? "gold" : "secondary"}
                            className="w-full"
                            onClick={() => handleBuy(item)}
                            disabled={!canAfford || busyKey !== null}
                            isLoading={isBusy}
                          >
                            <ShoppingCart className="w-3 h-3" />
                            {formatOVK(item.price_ovk)} OVK
                          </Button>
                        ) : own.equipped && getDecorRoom(own) !== room ? (
                          <Button
                            size="sm"
                            variant="purple"
                            className="w-full"
                            onClick={() => handleToggle(item, true)}
                            disabled={busyKey !== null}
                            isLoading={isBusy}
                          >
                            В комнате {getDecorRoom(own)} · перенести сюда
                          </Button>
                        ) : own.equipped ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="w-full"
                            onClick={() => handleToggle(item, false)}
                            disabled={busyKey !== null}
                            isLoading={isBusy}
                          >
                            <Check className="w-3 h-3" />
                            Комната {room} · снять на склад
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="purple"
                            className="w-full"
                            onClick={() => handleToggle(item, true)}
                            disabled={busyKey !== null}
                            isLoading={isBusy}
                          >
                            Установить
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
