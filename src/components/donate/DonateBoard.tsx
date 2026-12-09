"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Crown, Gift, Loader2, Package, Rocket, Ticket } from "lucide-react";
import { cn, formatOVK } from "@/lib/utils";
import { useGame } from "@/context/GameContext";
import {
  buyGemBooster,
  getDonateCatalog,
  getOrderStatus,
  redeemPromoCode,
  type IDonateCatalog,
} from "@/actions/donate";
import {
  GEM_BOOSTERS,
  VIP_BUFFER_BONUS_PERCENT,
  VIP_EXP_BONUS_PERCENT,
  formatMoney,
  isVipActive,
  type IDonatePackage,
  type TBoosterKind,
} from "@/lib/donate/catalog";
import { PaymentModal } from "./PaymentModal";
import { PixelGem, VipBadge } from "./PixelIcons";

type TTab = "gems" | "vip" | "bundles" | "boosters" | "promo";

const TABS: { key: TTab; label: string; icon: typeof Gift }[] = [
  { key: "gems", label: "Gems", icon: Gift },
  { key: "vip", label: "VIP", icon: Crown },
  { key: "bundles", label: "Наборы", icon: Package },
  { key: "boosters", label: "Бустеры", icon: Rocket },
  { key: "promo", label: "Промокод", icon: Ticket },
];

type TNote = { kind: "ok" | "err" | "wait"; text: string } | null;

export function DonateBoard() {
  const { profile, updateProfile, refreshProfile } = useGame();
  const [catalog, setCatalog] = useState<IDonateCatalog | null>(null);
  const [tab, setTab] = useState<TTab>("gems");
  const [buying, setBuying] = useState<IDonatePackage | null>(null);
  const [note, setNote] = useState<TNote>(null);
  const [promo, setPromo] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const gems = Number(profile?.gems ?? 0);
  const vipUntil = profile?.vip_until ?? null;

  const load = useCallback(async () => {
    const data = await getDonateCatalog();
    setCatalog(data);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash.replace("#", "") as TTab;
    if (TABS.some((t) => t.key === hash)) setTab(hash);
    if (params.get("canceled")) {
      setNote({ kind: "err", text: "Оплата отменена" });
      return;
    }
    const orderId = params.get("order");
    if (!orderId) return;
    setNote({ kind: "wait", text: "Проверяем оплату заказа..." });
    let tries = 0;
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      tries += 1;
      const order = await getOrderStatus(orderId);
      if (order?.status === "paid") {
        setNote({ kind: "ok", text: "Оплата получена — награда начислена!" });
        void refreshProfile();
        return;
      }
      if (order && (order.status === "canceled" || order.status === "failed")) {
        setNote({ kind: "err", text: "Платёж не прошёл или был отменён" });
        return;
      }
      if (tries >= 40) {
        setNote({ kind: "wait", text: "Платёж ещё обрабатывается. Награда придёт автоматически после подтверждения" });
        return;
      }
      window.setTimeout(() => void tick(), 3000);
    };
    void tick();
    return () => {
      stopped = true;
    };
  }, [refreshProfile]);

  const handlePaid = (message: string) => {
    setBuying(null);
    setNote({ kind: "ok", text: message });
    void refreshProfile();
  };

  const handlePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("promo");
    const result = await redeemPromoCode(promo);
    setBusy(null);
    setNote({ kind: result.success ? "ok" : "err", text: result.message });
    if (result.success) {
      setPromo("");
      updateProfile({
        ...(result.newGems !== undefined ? { gems: result.newGems } : {}),
        ...(result.newBalance !== undefined ? { balance_ovk: result.newBalance } : {}),
        ...(result.vipUntil !== undefined ? { vip_until: result.vipUntil } : {}),
      });
    }
  };

  const handleBooster = async (kind: TBoosterKind) => {
    setBusy(kind);
    const result = await buyGemBooster(kind);
    setBusy(null);
    setNote({ kind: result.success ? "ok" : "err", text: result.message });
    if (result.success) {
      updateProfile({
        ...(result.newGems !== undefined ? { gems: result.newGems } : {}),
        ...(result.newBalance !== undefined ? { balance_ovk: result.newBalance } : {}),
      });
      void refreshProfile();
    }
  };

  const packages = catalog?.packages ?? [];
  const byTab: Record<TTab, IDonatePackage[]> = {
    gems: packages.filter((p) => p.type === "gems"),
    vip: packages.filter((p) => p.type === "vip"),
    bundles: packages.filter((p) => p.type === "bundle" || p.type === "season_pass"),
    boosters: [],
    promo: [],
  };

  return (
    <div className="dn-page">
      <div className="dn-head">
        <div className="flex items-center gap-3">
          <span className="px-icon !w-10 !h-10">
            <PixelGem size={22} />
          </span>
          <div>
            <h1 className="px-title text-[12px] md:text-[14px]">Донат</h1>
            <p className="text-dark-muted text-xs mt-1">Gems, VIP, наборы и промокоды</p>
          </div>
        </div>
        <div className="dn-wallet">
          <span className="px-chip" title="Ваши Gems">
            <PixelGem />
            <span className="font-pixel text-[10px] text-px-cyan">{gems.toLocaleString("ru-RU")}</span>
          </span>
          <span className="px-chip" title="Баланс OVK">
            <span className="px-coin px-coin-sm" aria-hidden />
            <span className="font-pixel text-[9px] text-px-yellow">{formatOVK(profile?.balance_ovk ?? 0)}</span>
          </span>
          <VipBadge vipUntil={vipUntil} showOff />
          <Link href="/pass" className="px-btn px-btn-purple px-btn-sm">
            <Crown className="w-4 h-4" />
            Пропуск
          </Link>
        </div>
      </div>

      {note && <div className={cn("dn-note", `dn-note-${note.kind}`)}>{note.text}</div>}
      {catalog?.error && <div className="dn-note dn-note-err">{catalog.error}</div>}

      <div className="dn-tabs" role="tablist">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={cn("px-tab", tab === t.key && "px-tab-active")}
              onClick={() => setTab(t.key)}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {!catalog && (
        <div className="flex justify-center py-10">
          <Loader2 className="w-6 h-6 animate-spin text-px-cyan" />
        </div>
      )}

      {catalog && tab === "vip" && (
        <div className="dn-note">
          VIP даёт +{VIP_BUFFER_BONUS_PERCENT}% OVK к каждому сбору буфера, +{VIP_EXP_BONUS_PERCENT}% EXP и авто-сбор буфера, пока игра открыта.
          {isVipActive(vipUntil) && <> Активен до {new Date(vipUntil as string).toLocaleString("ru-RU")}.</>}
        </div>
      )}

      {catalog && (tab === "gems" || tab === "vip" || tab === "bundles") && (
        <div className="dn-grid">
          {byTab[tab].map((pkg) => (
            <PackageCard key={pkg.id} pkg={pkg} onBuy={() => setBuying(pkg)} />
          ))}
          {byTab[tab].length === 0 && <p className="text-dark-muted text-sm col-span-full">Пока нет предложений</p>}
        </div>
      )}

      {catalog && tab === "boosters" && (
        <div className="dn-grid">
          {GEM_BOOSTERS.map((b) => (
            <div key={b.kind} className="dn-card">
              <div className="dn-card-art">
                <Rocket className="w-8 h-8 text-px-green" />
              </div>
              <div className="dn-card-title">{b.title}</div>
              <div className="dn-card-desc">{b.description}</div>
              <button
                type="button"
                className="px-btn px-btn-primary px-btn-sm w-full"
                disabled={busy !== null || gems < b.cost}
                onClick={() => void handleBooster(b.kind)}
              >
                {busy === b.kind ? <Loader2 className="w-4 h-4 animate-spin" /> : <PixelGem size={12} />}
                {b.cost}
              </button>
            </div>
          ))}
        </div>
      )}

      {catalog && tab === "promo" && (
        <form className="dn-promo" onSubmit={handlePromo}>
          <input
            className="dn-input"
            value={promo}
            onChange={(e) => setPromo(e.target.value.toUpperCase())}
            placeholder="ПРОМОКОД"
            maxLength={32}
            aria-label="Промокод"
          />
          <button type="submit" className="px-btn px-btn-gold px-btn-md" disabled={busy !== null || promo.trim().length < 3}>
            {busy === "promo" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ticket className="w-4 h-4" />}
            OK
          </button>
        </form>
      )}

      {buying && catalog && (
        <PaymentModal pkg={buying} providers={catalog.providers} onClose={() => setBuying(null)} onPaid={handlePaid} />
      )}
    </div>
  );
}

function PackageCard({ pkg, onBuy }: { pkg: IDonatePackage; onBuy: () => void }) {
  return (
    <div className={cn("dn-card", pkg.is_popular && "dn-card-popular")}>
      {pkg.is_popular && <span className="dn-ribbon">Хит</span>}
      <div className="dn-card-art">
        {pkg.type === "vip" ? (
          <Crown className="w-9 h-9 text-px-yellow" />
        ) : pkg.type === "season_pass" ? (
          <Ticket className="w-9 h-9 text-px-purple" />
        ) : (
          <PixelGem size={40} />
        )}
      </div>
      <div className="dn-card-title">{pkg.title}</div>
      {pkg.gems_amount > 0 && (
        <div className="dn-amount">
          {pkg.gems_amount.toLocaleString("ru-RU")} Gems
          {pkg.bonus_gems > 0 && <span className="dn-bonus"> +{pkg.bonus_gems}</span>}
        </div>
      )}
      {pkg.vip_days > 0 && <div className="dn-bonus">VIP {pkg.vip_days} дн.</div>}
      {pkg.description && <div className="dn-card-desc">{pkg.description}</div>}
      <div className="dn-price">
        {pkg.price_uzs > 0 && <span>{formatMoney(pkg.price_uzs, "UZS")}</span>}
        {pkg.price_usd > 0 && <span className="dn-price-alt">{formatMoney(pkg.price_usd, "USD")}</span>}
      </div>
      <button type="button" className="px-btn px-btn-primary px-btn-sm w-full" onClick={onBuy}>
        Купить
      </button>
    </div>
  );
}
