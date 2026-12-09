"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Cpu, Loader2, Wrench, X } from "lucide-react";
import { cn, formatOVK } from "@/lib/utils";
import { useGame } from "@/context/GameContext";
import { getDonateCatalog, openLootBox, type ILootOpenResult } from "@/actions/donate";
import { lootChances, lootItemText, type ILootBox, type ILootBoxItem, type TLootItemType } from "@/lib/donate/catalog";
import { PixelChest, PixelGem } from "@/components/donate/PixelIcons";

const CELL = 84;
const REEL_LENGTH = 48;
const WIN_INDEX = 40;

type TPhase = "loading" | "spinning" | "done" | "error";

interface ISpin {
  box: ILootBox;
  phase: TPhase;
  reel: ILootBoxItem[];
  offset: number;
  result: ILootOpenResult | null;
}

function pickWeighted(items: ILootBoxItem[]): ILootBoxItem {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let roll = Math.random() * total;
  for (const item of items) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return items[items.length - 1];
}

function rarityColor(chance: number): string {
  if (chance < 5) return "var(--px-yellow)";
  if (chance < 15) return "var(--px-purple)";
  if (chance < 35) return "var(--px-cyan)";
  return "var(--px-muted)";
}

function ItemIcon({ type }: { type: TLootItemType }) {
  if (type === "miner") return <Cpu className="w-6 h-6 text-px-green" />;
  if (type === "parts") return <Wrench className="w-6 h-6 text-px-cyan" />;
  if (type === "gems") return <PixelGem size={24} />;
  return <span className="px-coin px-coin-lg" aria-hidden />;
}

function motionOff(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.motion === "off";
}

export function LootBoxSection() {
  const { profile, updateProfile, refreshMiners, refreshProfile } = useGame();
  const [boxes, setBoxes] = useState<ILootBox[] | null>(null);
  const [error, setError] = useState("");
  const [spin, setSpin] = useState<ISpin | null>(null);
  const windowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void getDonateCatalog().then((c) => {
      if (c.error) setError(c.error);
      setBoxes(c.boxes);
    });
  }, []);

  const finish = useCallback(() => {
    setSpin((prev) => (prev && prev.phase === "spinning" ? { ...prev, phase: "done" } : prev));
  }, []);

  const open = async (box: ILootBox, currency: "ovk" | "gems") => {
    if (box.items.length === 0) return;
    const reel = Array.from({ length: REEL_LENGTH }, () => pickWeighted(box.items));
    setSpin({ box, phase: "loading", reel, offset: 0, result: null });

    const result = await openLootBox(box.id, currency);
    if (!result.success) {
      setSpin((prev) => (prev ? { ...prev, phase: "error", result } : prev));
      return;
    }

    updateProfile({
      ...(result.newGems !== undefined ? { gems: result.newGems } : {}),
      ...(result.newBalance !== undefined ? { balance_ovk: result.newBalance } : {}),
    });
    if (result.itemType === "miner") void refreshMiners();
    if (result.itemType === "parts") void refreshProfile();

    const winner =
      box.items.find((i) => i.id === result.itemId) ??
      ({ id: result.itemId ?? 0, box_id: box.id, item_type: result.itemType ?? "ovk", item_value: result.itemValue ?? 0, label: result.label ?? "", weight: 1 } as ILootBoxItem);
    const nextReel = [...reel];
    nextReel[WIN_INDEX] = winner;

    const width = windowRef.current?.clientWidth ?? 320;
    const jitter = Math.floor(Math.random() * (CELL - 24)) - (CELL - 24) / 2;
    const target = WIN_INDEX * CELL + CELL / 2 - width / 2 + jitter;

    if (motionOff()) {
      setSpin({ box, phase: "done", reel: nextReel, offset: target, result });
      return;
    }
    setSpin({ box, phase: "spinning", reel: nextReel, offset: 0, result });
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setSpin((prev) => (prev ? { ...prev, offset: target } : prev));
      });
    });
    window.setTimeout(finish, 4800);
  };

  const gems = Number(profile?.gems ?? 0);
  const balance = Number(profile?.balance_ovk ?? 0);

  if (!boxes) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="w-6 h-6 animate-spin text-px-cyan" />
      </div>
    );
  }

  return (
    <div>
      {error && <div className="dn-note dn-note-err">{error}</div>}
      <div className="dn-note">
        Mystery Rigs: результат определяется на сервере, шансы указаны на карточке. Майнеры падают в инвентарь.
      </div>
      <div className="dn-grid">
        {boxes.map((box) => {
          const chances = lootChances(box.items);
          return (
            <div key={box.id} className="dn-card">
              <div className="dn-card-art lb-card-art">
                <PixelChest color={box.color} />
              </div>
              <div className="dn-card-title">{box.title}</div>
              {box.description && <div className="dn-card-desc">{box.description}</div>}
              <div className="lb-odds">
                {box.items.map((item) => (
                  <div key={item.id} className="lb-odds-row">
                    <span>{lootItemText(item.item_type, item.item_value, item.label)}</span>
                    <span style={{ color: rarityColor(chances.get(item.id) ?? 0) }}>{(chances.get(item.id) ?? 0).toFixed(1)}%</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-2">
                {box.price_ovk > 0 && (
                  <button
                    type="button"
                    className="px-btn px-btn-gold px-btn-sm w-full"
                    disabled={spin !== null || balance < box.price_ovk || box.items.length === 0}
                    onClick={() => void open(box, "ovk")}
                  >
                    <span className="px-coin px-coin-sm" aria-hidden />
                    {formatOVK(box.price_ovk)}
                  </button>
                )}
                {box.price_gems > 0 && (
                  <button
                    type="button"
                    className="px-btn px-btn-primary px-btn-sm w-full"
                    disabled={spin !== null || gems < box.price_gems || box.items.length === 0}
                    onClick={() => void open(box, "gems")}
                  >
                    <PixelGem size={12} />
                    {box.price_gems}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {boxes.length === 0 && <p className="text-dark-muted text-sm col-span-full">Кейсы скоро появятся</p>}
      </div>

      {spin && (
        <div className="px-modal-backdrop" role="dialog" aria-modal="true" aria-label="Открытие кейса">
          <div className="px-modal lb-modal px-panel p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="px-title text-[10px]">{spin.box.title}</h2>
              <button
                type="button"
                className="px-btn px-btn-ghost px-btn-icon"
                onClick={() => setSpin(null)}
                disabled={spin.phase === "loading" || spin.phase === "spinning"}
                aria-label="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="lb-reel-window" ref={windowRef}>
              <div
                className="lb-reel"
                style={{
                  transform: `translateX(${-spin.offset}px)`,
                  transition: spin.phase === "spinning" && spin.offset > 0 ? "transform 4.4s cubic-bezier(0.1, 0.75, 0.15, 1)" : "none",
                }}
                onTransitionEnd={finish}
              >
                {spin.reel.map((item, idx) => {
                  const chance = lootChances(spin.box.items).get(item.id) ?? 50;
                  return (
                    <div key={idx} className="lb-reel-item" style={{ "--lb-rarity": rarityColor(chance) } as React.CSSProperties}>
                      <span className="lb-reel-icon">
                        <ItemIcon type={item.item_type} />
                      </span>
                      <span>{lootItemText(item.item_type, item.item_value, item.label)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            {spin.phase === "loading" && (
              <div className="flex justify-center mt-3">
                <Loader2 className="w-5 h-5 animate-spin text-px-cyan" />
              </div>
            )}
            {spin.phase === "error" && <div className="dn-note dn-note-err mt-3 mb-0">{spin.result?.message}</div>}
            {spin.phase === "done" && spin.result && (
              <div className={cn("lb-result")}>
                {spin.result.message}
                <div className="mt-3">
                  <button type="button" className="px-btn px-btn-primary px-btn-sm" onClick={() => setSpin(null)}>
                    Забрать
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
