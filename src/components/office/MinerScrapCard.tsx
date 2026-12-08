"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Recycle } from "lucide-react";
import { useGame } from "@/context/GameContext";
import { useSfx } from "@/hooks/useSfx";
import { cn } from "@/lib/utils";
import { getDisassembleParts } from "@/lib/game/systems";
import { MinerVisual } from "@/components/miners/MinerVisual";

interface MinerScrapCardProps {
  className?: string;
}

export function MinerScrapCard({ className }: MinerScrapCardProps) {
  const { userMiners, miners, systems, disassembleUserMiners } = useGame();
  const sfx = useSfx();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const inventory = useMemo(
    () =>
      userMiners
        .filter((um) => um.slot_index === null)
        .map((um) => ({ ...um, miner: um.miner ?? miners.find((m) => m.id === um.miner_id) }))
        .sort((a, b) => (a.miner?.id ?? 0) - (b.miner?.id ?? 0)),
    [userMiners, miners]
  );

  useEffect(() => {
    setPicked((prev) => {
      const valid = new Set(inventory.map((um) => um.id));
      const next = new Set(Array.from(prev).filter((id) => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [inventory]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(id);
  }, [notice]);

  const pickedParts = inventory
    .filter((um) => picked.has(um.id))
    .reduce((sum, um) => sum + getDisassembleParts(um.miner?.tier ?? 1, um.upgrade_level), 0);

  const scrap = async () => {
    if (busy || picked.size === 0) return;
    setBusy(true);
    try {
      const r = await disassembleUserMiners(Array.from(picked));
      sfx(r.success ? "merge" : "error");
      setNotice({ ok: r.success, text: r.message });
      if (r.success) setPicked(new Set());
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn("osys-card osys-card-wide", className)}>
      <div className="osys-card-title">
        <Recycle className="w-3.5 h-3.5" /> Разбор на детали · у вас {systems.parts} дет.
      </div>
      {notice && <p className={cn("osys-hint", notice.ok ? "text-px-green" : "text-px-red")}>{notice.text}</p>}
      {inventory.length === 0 ? (
        <p className="osys-hint">Инвентарь пуст — разбирать нечего. Детали идут на прокачку майнеров (кнопка «Улучшить за детали» в карточке) и обслуживание.</p>
      ) : (
        <>
          <div className="osys-scrap-list">
            {inventory.map((um) => {
              const on = picked.has(um.id);
              const parts = getDisassembleParts(um.miner?.tier ?? 1, um.upgrade_level);
              return (
                <button
                  key={um.id}
                  type="button"
                  className={cn("osys-scrap", on && "osys-scrap-on")}
                  onClick={() => {
                    setConfirm(false);
                    setPicked((prev) => {
                      const next = new Set(prev);
                      if (next.has(um.id)) next.delete(um.id);
                      else if (next.size < 50) next.add(um.id);
                      return next;
                    });
                  }}
                  title={`${um.miner?.name ?? "Майнер"} → ${parts} дет.`}
                  aria-pressed={on}
                >
                  {um.miner && (
                    <MinerVisual
                      minerId={um.miner.id}
                      tier={um.miner.tier}
                      rarity={um.miner.rarity}
                      imageUrl={um.miner.image_url}
                      upgradeLevel={um.upgrade_level}
                      size="xs"
                    />
                  )}
                  <span className="osys-scrap-meta">#{um.miner_id} · {parts}</span>
                </button>
              );
            })}
          </div>
          <div className="flex gap-1">
            {confirm ? (
              <>
                <button
                  type="button"
                  className="px-btn px-btn-sm px-btn-danger flex-1"
                  disabled={busy || picked.size === 0}
                  onClick={() => void scrap()}
                >
                  {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Recycle className="w-3 h-3" />}
                  Разобрать {picked.size} шт. навсегда
                </button>
                <button type="button" className="px-btn px-btn-sm px-btn-ghost" onClick={() => setConfirm(false)}>
                  Отмена
                </button>
              </>
            ) : (
              <button
                type="button"
                className="px-btn px-btn-sm px-btn-secondary flex-1"
                disabled={busy || picked.size === 0}
                onClick={() => setConfirm(true)}
              >
                <Recycle className="w-3 h-3" />
                Разобрать выбранные ({picked.size}) → +{pickedParts} дет.
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
