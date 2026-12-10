"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Cpu, Gem, Package, Palette, RefreshCw, ShoppingCart, Tag, X } from "lucide-react";
import { useGame } from "@/context/GameContext";
import { MinerVisual } from "@/components/miners/MinerVisual";
import { RewardSprite } from "@/components/donate/RewardSprite";
import { cn, formatOVK } from "@/lib/utils";
import { buyMarketListing, cancelMarketListing, createMarketListing, getMarketListings } from "@/actions/market";
import {
  MARKET_FEE_PERCENT,
  MARKET_ITEM_LABELS,
  getMarketFee,
  getSellerPayout,
  type IMarketListing,
  type TMarketCurrency,
  type TMarketItemType,
} from "@/lib/game/market";

type TView = "browse" | "sell" | "mine";
type TFilter = TMarketItemType | "all";

const FILTERS: { key: TFilter; label: string }[] = [
  { key: "all", label: "Все" },
  { key: "miner", label: MARKET_ITEM_LABELS.miner },
  { key: "decor", label: MARKET_ITEM_LABELS.decor },
  { key: "parts", label: MARKET_ITEM_LABELS.parts },
];

function priceLabel(price: number, currency: TMarketCurrency): string {
  return currency === "gems" ? `${Math.floor(price).toLocaleString("ru-RU")} Gems` : `${formatOVK(price)} OVK`;
}

export function MarketBoard() {
  const { profile, miners, userMiners, decorCatalog, userDecor, updateProfile, refreshMiners, refreshDecor, refreshProfile } =
    useGame();
  const [view, setView] = useState<TView>("browse");
  const [filter, setFilter] = useState<TFilter>("all");
  const [listings, setListings] = useState<IMarketListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [note, setNote] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [sellType, setSellType] = useState<TMarketItemType>("miner");
  const [sellItem, setSellItem] = useState("");
  const [sellAmount, setSellAmount] = useState("10");
  const [sellPrice, setSellPrice] = useState("");
  const [sellCurrency, setSellCurrency] = useState<TMarketCurrency>("ovk");
  const [selling, setSelling] = useState(false);

  const balance = Number(profile?.balance_ovk ?? 0);
  const gems = Number(profile?.gems ?? 0);
  const parts = Number(profile?.parts ?? 0);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await getMarketListings(null);
    setListings(res.listings);
    if (res.error) setNote({ kind: "err", text: res.error });
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const minerById = useMemo(() => new Map(miners.map((m) => [m.id, m])), [miners]);
  const decorByKey = useMemo(() => new Map(decorCatalog.map((d) => [d.key, d])), [decorCatalog]);

  const active = listings.filter((l) => l.status === "active" && (filter === "all" || l.itemType === filter));
  const mine = listings.filter((l) => l.isMine || l.boughtByMe);

  const sellableMiners = userMiners.filter((um) => um.slot_index === null);
  const sellableDecor = userDecor.filter((d) => !d.equipped);

  const itemName = (l: IMarketListing): string => {
    if (l.itemType === "miner") {
      const m = l.minerId ? minerById.get(l.minerId) : undefined;
      return `${m?.name ?? `Майнер #${l.minerId}`}${l.upgradeLevel > 0 ? ` +${l.upgradeLevel}` : ""}`;
    }
    if (l.itemType === "decor") return decorByKey.get(l.decorKey ?? "")?.name ?? "Декор";
    return `${l.partsAmount.toLocaleString("ru-RU")} деталей`;
  };

  const itemArt = (l: IMarketListing) => {
    if (l.itemType === "miner" && l.minerId) {
      const m = minerById.get(l.minerId);
      return (
        <MinerVisual
          minerId={l.minerId}
          tier={m?.tier ?? 1}
          rarity={m?.rarity}
          imageUrl={m?.image_url}
          upgradeLevel={l.upgradeLevel}
          size="sm"
        />
      );
    }
    if (l.itemType === "decor") {
      const d = decorByKey.get(l.decorKey ?? "");
      return d?.image_url ? (
        <img src={d.image_url} alt="" className="mk-art-img" />
      ) : (
        <RewardSprite type="package" size={36} />
      );
    }
    return <RewardSprite type="parts" size={36} />;
  };

  const afterTrade = async (r: { newBalance?: number; newGems?: number }) => {
    const updates: { balance_ovk?: number; gems?: number } = {};
    if (typeof r.newBalance === "number") updates.balance_ovk = r.newBalance;
    if (typeof r.newGems === "number") updates.gems = r.newGems;
    if (Object.keys(updates).length > 0) updateProfile(updates);
    await Promise.all([refreshMiners(), refreshDecor(), refreshProfile(), load()]);
  };

  const buy = async (l: IMarketListing) => {
    if (busyId) return;
    setBusyId(l.id);
    setNote(null);
    const r = await buyMarketListing(l.id);
    setNote({ kind: r.success ? "ok" : "err", text: r.message });
    if (r.success) await afterTrade(r);
    setBusyId(null);
  };

  const cancel = async (l: IMarketListing) => {
    if (busyId) return;
    setBusyId(l.id);
    setNote(null);
    const r = await cancelMarketListing(l.id);
    setNote({ kind: r.success ? "ok" : "err", text: r.message });
    if (r.success) await afterTrade(r);
    setBusyId(null);
  };

  const priceNum = Number(sellPrice.replace(",", "."));
  const sell = async () => {
    if (selling) return;
    setSelling(true);
    setNote(null);
    const r = await createMarketListing({
      type: sellType,
      item: sellItem,
      amount: Number(sellAmount),
      price: priceNum,
      currency: sellCurrency,
    });
    setNote({ kind: r.success ? "ok" : "err", text: r.message });
    if (r.success) {
      setSellItem("");
      setSellPrice("");
      await afterTrade(r);
      setView("mine");
    }
    setSelling(false);
  };

  const canAfford = (l: IMarketListing) => (l.currency === "gems" ? gems >= l.price : balance >= l.price);

  return (
    <div className="dn-page mk-page">
      <div className="dn-head">
        <div className="flex items-center gap-3">
          <span className="px-icon !w-10 !h-10">
            <ArrowLeftRight className="w-5 h-5 text-px-cyan" />
          </span>
          <div>
            <h1 className="px-title text-[12px] md:text-[14px]">Биржа / Маркет</h1>
            <p className="text-dark-muted text-xs mt-1">Торговля между игроками · комиссия {MARKET_FEE_PERCENT}%</p>
          </div>
        </div>
        <div className="dn-wallet">
          <span className="px-chip" title="Баланс OVK">
            <span className="px-coin px-coin-sm" aria-hidden />
            <span className="font-pixel text-[9px] text-px-yellow">{formatOVK(balance)}</span>
          </span>
          <span className="px-chip" title="Gems">
            <Gem className="w-3.5 h-3.5 text-px-cyan" />
            <span className="font-pixel text-[9px] text-px-cyan">{gems.toLocaleString("ru-RU")}</span>
          </span>
          <span className="px-chip" title="Детали">
            <Package className="w-3.5 h-3.5 text-px-green" />
            <span className="font-pixel text-[9px] text-px-text">{parts.toLocaleString("ru-RU")}</span>
          </span>
        </div>
      </div>

      <div className="dn-tabs" role="tablist">
        {(
          [
            { key: "browse", label: "Лоты", icon: ShoppingCart },
            { key: "sell", label: "Продать", icon: Tag },
            { key: "mine", label: "Мои сделки", icon: RefreshCw },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={view === t.key}
              className={cn("px-tab", view === t.key && "px-tab-active")}
              onClick={() => {
                setView(t.key);
                setNote(null);
              }}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {note && <div className={cn("dn-note", `dn-note-${note.kind}`)}>{note.text}</div>}

      {view === "browse" && (
        <>
          <div className="mk-filters">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                className={cn("mk-filter", filter === f.key && "mk-filter-on")}
                onClick={() => setFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
            <button type="button" className="mk-filter ml-auto" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            </button>
          </div>
          {loading && <p className="px-label">Загрузка…</p>}
          {!loading && active.length === 0 && <p className="mk-empty">Пока нет лотов. Выставьте свой первым!</p>}
          <div className="mk-grid">
            {active.map((l) => (
              <article key={l.id} className="mk-card">
                <div className="mk-art">{itemArt(l)}</div>
                <div className="mk-body">
                  <div className="mk-kind">{MARKET_ITEM_LABELS[l.itemType]}</div>
                  <div className="mk-name">{itemName(l)}</div>
                  <div className="px-label truncate">Продавец: {l.sellerName}</div>
                  <div className={cn("mk-price", l.currency === "gems" ? "text-px-cyan" : "text-px-yellow")}>
                    {priceLabel(l.price, l.currency)}
                  </div>
                </div>
                {l.isMine ? (
                  <button
                    type="button"
                    className="px-btn px-btn-secondary px-btn-sm w-full"
                    disabled={busyId === l.id}
                    onClick={() => void cancel(l)}
                  >
                    <X className="w-3.5 h-3.5" /> Снять
                  </button>
                ) : (
                  <button
                    type="button"
                    className="px-btn px-btn-primary px-btn-sm w-full"
                    disabled={busyId !== null || !canAfford(l)}
                    onClick={() => void buy(l)}
                  >
                    {busyId === l.id ? "…" : canAfford(l) ? "Купить" : "Не хватает"}
                  </button>
                )}
              </article>
            ))}
          </div>
        </>
      )}

      {view === "sell" && (
        <div className="mk-sell px-panel">
          <div className="mk-filters">
            {(["miner", "decor", "parts"] as const).map((t) => {
              const Icon = t === "miner" ? Cpu : t === "decor" ? Palette : Package;
              return (
                <button
                  key={t}
                  type="button"
                  className={cn("mk-filter", sellType === t && "mk-filter-on")}
                  onClick={() => {
                    setSellType(t);
                    setSellItem("");
                  }}
                >
                  <Icon className="w-3.5 h-3.5" /> {MARKET_ITEM_LABELS[t]}
                </button>
              );
            })}
          </div>

          {sellType === "miner" && (
            <label className="mk-field">
              <span className="px-label">Майнер из инвентаря (со стеллажа сначала уберите)</span>
              <select className="dn-input" value={sellItem} onChange={(e) => setSellItem(e.target.value)}>
                <option value="">— выберите —</option>
                {sellableMiners.map((um) => (
                  <option key={um.id} value={um.id}>
                    {um.miner?.name ?? `#${um.miner_id}`}
                    {(um.upgrade_level ?? 0) > 0 ? ` +${um.upgrade_level}` : ""} · T{um.miner?.tier ?? "?"}
                  </option>
                ))}
              </select>
            </label>
          )}
          {sellType === "decor" && (
            <label className="mk-field">
              <span className="px-label">Декор со склада (снятый)</span>
              <select className="dn-input" value={sellItem} onChange={(e) => setSellItem(e.target.value)}>
                <option value="">— выберите —</option>
                {sellableDecor.map((d) => (
                  <option key={d.decor_key} value={d.decor_key}>
                    {decorByKey.get(d.decor_key)?.name ?? d.decor_key}
                  </option>
                ))}
              </select>
            </label>
          )}
          {sellType === "parts" && (
            <label className="mk-field">
              <span className="px-label">Количество деталей (есть {parts})</span>
              <input
                className="dn-input"
                inputMode="numeric"
                value={sellAmount}
                onChange={(e) => setSellAmount(e.target.value.replace(/[^0-9]/g, ""))}
              />
            </label>
          )}

          <div className="mk-price-row">
            <label className="mk-field flex-1">
              <span className="px-label">Цена</span>
              <input
                className="dn-input"
                inputMode="decimal"
                value={sellPrice}
                onChange={(e) => setSellPrice(e.target.value.replace(/[^0-9.,]/g, ""))}
                placeholder="0"
              />
            </label>
            <div className="mk-field">
              <span className="px-label">Валюта</span>
              <div className="mk-filters">
                {(["ovk", "gems"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={cn("mk-filter", sellCurrency === c && "mk-filter-on")}
                    onClick={() => setSellCurrency(c)}
                  >
                    {c === "ovk" ? "OVK" : "Gems"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {priceNum > 0 && (
            <p className="px-label">
              Комиссия биржи {priceLabel(getMarketFee(priceNum, sellCurrency), sellCurrency)} · вы получите{" "}
              {priceLabel(getSellerPayout(priceNum, sellCurrency), sellCurrency)}
            </p>
          )}

          <button
            type="button"
            className="px-btn px-btn-gold px-btn-md w-full"
            disabled={selling || !(priceNum > 0) || (sellType !== "parts" && !sellItem)}
            onClick={() => void sell()}
          >
            {selling ? "…" : "Выставить лот"}
          </button>
          <p className="px-label">Предмет уходит со склада сразу и возвращается, если снять лот. Не больше 20 активных лотов.</p>
        </div>
      )}

      {view === "mine" && (
        <div className="mk-history">
          {mine.length === 0 && <p className="mk-empty">Сделок пока нет</p>}
          {mine.map((l) => (
            <div key={l.id} className="mk-row">
              <div className="mk-art mk-art-sm">{itemArt(l)}</div>
              <div className="min-w-0 flex-1">
                <div className="mk-name truncate">{itemName(l)}</div>
                <div className="px-label">
                  {l.boughtByMe ? "Куплено" : l.status === "sold" ? "Продано" : l.status === "canceled" ? "Снято" : "На продаже"} ·{" "}
                  {new Date(l.closedAt ?? l.createdAt).toLocaleDateString("ru-RU")}
                </div>
              </div>
              <div className={cn("mk-price", l.currency === "gems" ? "text-px-cyan" : "text-px-yellow")}>
                {priceLabel(l.price, l.currency)}
              </div>
              {l.isMine && l.status === "active" && (
                <button
                  type="button"
                  className="px-btn px-btn-secondary px-btn-sm"
                  disabled={busyId === l.id}
                  onClick={() => void cancel(l)}
                  aria-label="Снять лот"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
