"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useGame } from "@/context/GameContext";
import { buyRack, syncBalance } from "@/actions/miners";
import { getRackCost } from "@/lib/game/economy";
import { MAX_RACKS, SLOTS_PER_RACK, getMinerCapacity, getRackCount } from "@/lib/game/placement";
import { cn, formatOVK } from "@/lib/utils";
import { useSfx } from "@/hooks/useSfx";
import { Check, Lock, Server, ShoppingCart } from "lucide-react";

export function RackShopSection() {
  const { profile, stats, updateProfile, refreshProfile } = useGame();
  const [buying, setBuying] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const sfx = useSfx();

  if (!profile) return null;

  const owned = getRackCount(profile);
  const capacity = getMinerCapacity(profile);
  const used = stats?.usedSlots ?? 0;
  const nextCost = getRackCost(owned);
  const isMax = owned >= MAX_RACKS || nextCost === null;
  const canAfford = nextCost !== null && profile.balance_ovk >= nextCost;

  const handleBuy = async () => {
    if (buying || isMax || !canAfford) return;
    setBuying(true);
    setMessage(null);
    try {
      await syncBalance(profile.balance_ovk);
      const result = await buyRack();
      if (result.success && result.newBalance !== undefined && result.newRacks !== undefined) {
        sfx("buy");
        updateProfile({
          balance_ovk: result.newBalance,
          rack_count: result.newRacks,
          office_slots: result.newSlots ?? result.newRacks * SLOTS_PER_RACK,
        });
        setMessage({ ok: true, text: result.message });
      } else {
        sfx("error");
        setMessage({ ok: false, text: result.message });
        await refreshProfile();
      }
    } catch {
      sfx("error");
      setMessage({ ok: false, text: "Ошибка соединения" });
    } finally {
      setBuying(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="px-panel p-3 flex items-center gap-3">
        <span className="px-icon" style={{ "--px-icon": "var(--px-cyan-dk)" } as React.CSSProperties}>
          <Server className="w-4 h-4" />
        </span>
        <div className="flex-1">
          <div className="px-label">Места для майнеров</div>
          <div className="px-value" style={{ "--px-value": "var(--px-cyan)" } as React.CSSProperties}>
            {used}/{capacity}
          </div>
        </div>
        <p className="hidden md:block text-[11px] text-dark-muted max-w-xs">
          Каждый стеллаж — {SLOTS_PER_RACK} мест (3 полки по 2 майнера). Стартовый стеллаж уже стоит в офисе.
        </p>
      </div>

      {message && (
        <div className={cn("px-panel p-3 text-xs", message.ok ? "text-px-green" : "text-px-red")}>
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: MAX_RACKS }, (_, i) => {
          const number = i + 1;
          const isOwned = number <= owned;
          const isNext = number === owned + 1;
          const price = getRackCost(i);
          return (
            <div key={number} className={cn("px-panel decor-card", isOwned && "decor-card-on")}>
              <div className="px-rack-shop-preview">
                <div
                  className={cn(
                    "px-rack-mini",
                    isOwned && "px-rack-mini-owned",
                    !isOwned && !isNext && "px-rack-mini-locked"
                  )}
                />
              </div>
              <div className="p-3 flex-1 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-sm">Стеллаж #{number}</div>
                  <span className="px-badge" style={{ background: "var(--px-cyan-dk)" }}>
                    +{SLOTS_PER_RACK}
                  </span>
                </div>
                <p className="text-[11px] text-dark-muted">
                  {number === 1 ? "Стартовый стеллаж в комнате" : `Места ${i * SLOTS_PER_RACK + 1}–${number * SLOTS_PER_RACK}`}
                </p>
                <div className="mt-auto">
                  {isOwned ? (
                    <div className="text-center py-1 px-label text-px-green flex items-center justify-center gap-1">
                      <Check className="w-3 h-3" />
                      Установлен
                    </div>
                  ) : isNext ? (
                    <Button
                      size="sm"
                      variant={canAfford ? "gold" : "secondary"}
                      className="w-full"
                      onClick={handleBuy}
                      disabled={!canAfford || buying}
                      isLoading={buying}
                    >
                      <ShoppingCart className="w-3 h-3" />
                      {formatOVK(price ?? 0)} OVK
                    </Button>
                  ) : (
                    <div className="text-center py-1 px-label flex items-center justify-center gap-1">
                      <Lock className="w-3 h-3" />
                      Сначала стеллаж #{number - 1}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
