"use client";

import { Server } from "lucide-react";
import { useGame } from "@/context/GameContext";
import { cn } from "@/lib/utils";
import { getRackSlotRanges } from "@/lib/game/placement";
import { resolveRarity } from "@/components/miners/MinerVisual";

export function RackInventoryList() {
  const { profile, userMiners, rackCatalog, systems } = useGame();
  if (!profile) return null;
  const ranges = getRackSlotRanges(profile);

  return (
    <div className="rinv">
      <p className="osys-hint px-3 pt-3">
        Заполненный стеллаж даёт +3% к скорости буферов, все майнеры одной редкости — ещё +2%. Сейчас: +{systems.rackBonus.toFixed(0)}%.
      </p>
      <ul className="rinv-list">
        {ranges.map((range) => {
          const placed = userMiners.filter(
            (um) => um.slot_index !== null && um.slot_index >= range.start && um.slot_index < range.start + range.cap
          );
          const full = placed.length >= range.cap;
          const rarities = new Set(placed.map((um) => resolveRarity(um.miner_id, um.miner?.rarity)));
          const bonus = full ? (rarities.size === 1 ? 5 : 3) : 0;
          const name =
            range.index === 0 && (profile.prestige_level ?? 0) > 0
              ? `DC · P${profile.prestige_level}`
              : range.id !== null
              ? rackCatalog.find((r) => r.id === range.id)?.name ?? `Стеллаж #${range.id}`
              : "Стандартный стеллаж";
          const pct = range.cap > 0 ? Math.min(100, (placed.length / range.cap) * 100) : 0;
          return (
            <li key={range.index} className={cn("rinv-row", full && "rinv-row-full")}>
              <span className="rinv-icon" aria-hidden>
                <Server className="w-4 h-4" />
              </span>
              <div className="flex-1 min-w-0">
                <div className="rinv-name">
                  {range.index + 1}. {name}
                </div>
                <div className="osys-gauge rinv-gauge" aria-hidden>
                  <i className={full ? "osys-heat-bg-cool" : "osys-heat-bg-warm"} style={{ width: `${pct}%` }} />
                </div>
                <div className="osys-hint">
                  Слоты {range.start + 1}–{range.start + range.cap} · занято {placed.length}/{range.cap}
                </div>
              </div>
              <span className={cn("rinv-bonus", bonus > 0 && "rinv-bonus-on")}>{bonus > 0 ? `+${bonus}%` : "—"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
