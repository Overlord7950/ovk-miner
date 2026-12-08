"use client";

import { useState, useMemo } from "react";
import { MinerCard } from "./MinerCard";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useGame } from "@/context/GameContext";
import { isShowcaseMiner } from "@/lib/game/showcase";
import { cn, getTierColor, getTierBgColor } from "@/lib/utils";
import type { MinerTier } from "@/types/game";
import { Filter, ChevronDown, ChevronUp } from "lucide-react";

export function ShopGrid() {
  const { miners: allMiners, profile, isLoading, userMiners } = useGame();
  const [mergeOnly, setMergeOnly] = useState(false);
  const owned = useMemo(() => {
    const map = new Map<number, number>();
    for (const um of userMiners) map.set(um.miner_id, (map.get(um.miner_id) ?? 0) + 1);
    return map;
  }, [userMiners]);
  const miners = useMemo(
    () => allMiners.filter((m) => m.is_active !== false && isShowcaseMiner(m)),
    [allMiners]
  );
  const [selectedTier, setSelectedTier] = useState<MinerTier | "all">("all");
  const [showAffordableOnly, setShowAffordableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"id" | "price" | "income" | "roi">("id");
  const [sortAsc, setSortAsc] = useState(true);

  const balance = profile?.balance_ovk ?? 0;

  const filteredMiners = useMemo(() => {
    let filtered = miners;

    if (selectedTier !== "all") {
      filtered = filtered.filter((m) => m.tier === selectedTier);
    }

    if (showAffordableOnly) {
      filtered = filtered.filter((m) => balance >= m.price_ovk);
    }

    if (mergeOnly) {
      filtered = filtered.filter((m) => (owned.get(m.id) ?? 0) % 3 === 2);
    }

    return filtered;
  }, [miners, selectedTier, showAffordableOnly, balance, mergeOnly, owned]);

  const nearMergeCount = miners.filter((m) => (owned.get(m.id) ?? 0) % 3 === 2).length;

  const sortedMiners = useMemo(() => {
    return [...filteredMiners].sort((a, b) => {
      let comparison = 0;

      switch (sortBy) {
        case "price":
          comparison = a.price_ovk - b.price_ovk;
          break;
        case "income":
          comparison = a.ovk_per_minute - b.ovk_per_minute;
          break;
        case "roi":
          const roiA = a.price_ovk / a.ovk_per_minute;
          const roiB = b.price_ovk / b.ovk_per_minute;
          comparison = roiA - roiB;
          break;
        default:
          comparison = a.id - b.id;
      }

      return sortAsc ? comparison : -comparison;
    });
  }, [filteredMiners, sortBy, sortAsc]);

  const affordableCount = useMemo(() => {
    return miners.filter((m) => balance >= m.price_ovk).length;
  }, [miners, balance]);

  const tierCounts = useMemo(() => {
    const counts: Record<number, { total: number; affordable: number }> = {};
    for (let i = 1; i <= 10; i++) {
      const tierMiners = miners.filter((m) => m.tier === i);
      counts[i] = {
        total: tierMiners.length,
        affordable: tierMiners.filter((m) => balance >= m.price_ovk).length,
      };
    }
    return counts;
  }, [miners, balance]);

  if (isLoading) {
    return (
      <Card className="animate-pulse">
        <div className="h-64 bg-dark-border/20 rounded-lg" />
      </Card>
    );
  }

  const tiers: (MinerTier | "all")[] = ["all", 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  const handleSort = (newSort: typeof sortBy) => {
    if (sortBy === newSort) {
      setSortAsc(!sortAsc);
    } else {
      setSortBy(newSort);
      setSortAsc(true);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="py-3">
          <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-2">
            {tiers.map((tier) => {
              const isSelected = selectedTier === tier;
              const label = tier === "all" ? "Все" : `T${tier}`;
              const count = tier === "all"
                ? miners.length
                : tierCounts[tier as number]?.total || 0;
              const affordCount = tier === "all"
                ? affordableCount
                : tierCounts[tier as number]?.affordable || 0;

              return (
                <button
                  key={tier}
                  onClick={() => setSelectedTier(tier)}
                  className={cn(
                    "flex flex-col items-center px-3 py-2 rounded-lg transition-all min-w-[50px]",
                    isSelected
                      ? "ring-2 ring-ovk-400/50 bg-ovk-600"
                      : "bg-dark-card border border-dark-border hover:border-ovk-500/50",
                    tier !== "all" && getTierBgColor(tier as number)
                  )}
                >
                  <span className={cn(
                    "text-sm font-semibold",
                    isSelected ? "text-white" : tier === "all" ? "text-dark-text" : getTierColor(tier as number)
                  )}>
                    {label}
                  </span>
                  <span className={cn(
                    "text-[10px]",
                    isSelected ? "text-white/70" : "text-dark-muted"
                  )}>
                    {affordCount}/{count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-dark-border">
            <div className="flex items-center gap-1 text-sm text-dark-muted">
              <Filter className="w-4 h-4" />
              <span>Сорт:</span>
            </div>

            {[
              { key: "id", label: "№" },
              { key: "price", label: "Цена" },
              { key: "income", label: "Доход" },
              { key: "roi", label: "ROI" },
            ].map((option) => (
              <Button
                key={option.key}
                size="sm"
                variant={sortBy === option.key ? "primary" : "ghost"}
                onClick={() => handleSort(option.key as typeof sortBy)}
                className="text-xs px-2 py-1"
              >
                {option.label}
                {sortBy === option.key && (
                  sortAsc ? <ChevronUp className="w-3 h-3 ml-1" /> : <ChevronDown className="w-3 h-3 ml-1" />
                )}
              </Button>
            ))}

            <div className="flex-1" />

            <Button
              size="sm"
              variant={mergeOnly ? "purple" : "secondary"}
              onClick={() => setMergeOnly(!mergeOnly)}
              className="text-xs"
              title="Модели, где покупка одной копии даёт 3/3 для слияния"
            >
              Слияние 2/3 → 3/3
              <span className="ml-1 opacity-70">({nearMergeCount})</span>
            </Button>

            <Button
              size="sm"
              variant={showAffordableOnly ? "primary" : "secondary"}
              onClick={() => setShowAffordableOnly(!showAffordableOnly)}
              className="text-xs"
            >
              {showAffordableOnly ? "Все" : "Доступные"}
              <span className="ml-1 opacity-70">({affordableCount})</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="text-sm text-dark-muted">
        Показано: {sortedMiners.length} из {miners.length} майнеров
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {sortedMiners.map((miner) => (
          <MinerCard
            key={miner.id}
            miner={miner}
            canAfford={balance >= miner.price_ovk}
            ownedCount={owned.get(miner.id) ?? 0}
          />
        ))}
      </div>

      {sortedMiners.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-dark-muted">
            <p>Майнеры не найдены</p>
            {showAffordableOnly && (
              <p className="text-sm mt-2">
                Попробуйте убрать фильтр «Доступные»
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
