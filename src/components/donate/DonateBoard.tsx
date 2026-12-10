"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Crown, Loader2, Rocket, Ticket } from "lucide-react";
import { cn, formatOVK } from "@/lib/utils";
import { useGame } from "@/context/GameContext";
import {
  buyGemBooster,
  getMyPromoActivations,
  redeemPromoCode,
  type IPromoActivationView,
} from "@/actions/donate";
import {
  GEM_BOOSTERS,
  VIP_BUFFER_BONUS_PERCENT,
  VIP_EXP_BONUS_PERCENT,
  isVipActive,
  promoGrantParts,
  type IPromoGrant,
  type TBoosterKind,
} from "@/lib/donate/catalog";
import { PixelGem, VipBadge } from "./PixelIcons";
import { RewardSprite, type TSpriteKey } from "./RewardSprite";

type TTab = "promo" | "boosters";

const TABS: { key: TTab; label: string; icon: typeof Ticket }[] = [
  { key: "promo", label: "Промокод", icon: Ticket },
  { key: "boosters", label: "Бустеры за Gems", icon: Rocket },
];

const PERKS: { sprite: TSpriteKey; text: string }[] = [
  { sprite: "gems", text: "Gems — для бустеров и кейсов" },
  { sprite: "vip_days", text: `VIP: +${VIP_BUFFER_BONUS_PERCENT}% OVK и +${VIP_EXP_BONUS_PERCENT}% EXP` },
  { sprite: "pass", text: "VIP-дорожка Сезонного пропуска" },
  { sprite: "ovk", text: "OVK сразу на баланс" },
  { sprite: "package", text: "Бонусные наборы" },
];

type TNote = { kind: "ok" | "err"; text: string } | null;

interface IPromoSuccess {
  code: string;
  title?: string;
  grant: IPromoGrant;
}

function grantItems(g: IPromoGrant): { sprite: TSpriteKey; text: string }[] {
  const items: ({ sprite: TSpriteKey; text: string } | null)[] = [
    g.package_title ? { sprite: "package", text: `Набор «${g.package_title}»` } : null,
    g.gems > 0 ? { sprite: "gems", text: `+${g.gems.toLocaleString("ru-RU")} Gems` } : null,
    g.ovk > 0 ? { sprite: "ovk", text: `+${formatOVK(g.ovk)} OVK` } : null,
    g.vip_days > 0 ? { sprite: "vip_days", text: `VIP +${g.vip_days} дн.` } : null,
    g.season_pass ? { sprite: "pass", text: "VIP-дорожка пропуска открыта" } : null,
  ];
  return items.filter((v): v is { sprite: TSpriteKey; text: string } => v !== null);
}

export function DonateBoard() {
  const { profile, updateProfile, refreshProfile } = useGame();
  const [tab, setTab] = useState<TTab>("promo");
  const [note, setNote] = useState<TNote>(null);
  const [promo, setPromo] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [success, setSuccess] = useState<IPromoSuccess | null>(null);
  const [history, setHistory] = useState<IPromoActivationView[]>([]);

  const gems = Number(profile?.gems ?? 0);
  const vipUntil = profile?.vip_until ?? null;

  const loadHistory = useCallback(async () => {
    setHistory(await getMyPromoActivations());
  }, []);

  useEffect(() => {
    const hash = window.location.hash.replace("#", "") as TTab;
    if (TABS.some((t) => t.key === hash)) setTab(hash);
    void loadHistory();
  }, [loadHistory]);

  const handlePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = promo.trim().toUpperCase();
    setBusy("promo");
    setNote(null);
    setSuccess(null);
    const result = await redeemPromoCode(code);
    setBusy(null);
    if (!result.success) {
      setNote({ kind: "err", text: result.message });
      return;
    }
    setPromo("");
    setSuccess({ code, title: result.title, grant: result.grant ?? { gems: 0, ovk: 0, vip_days: 0, season_pass: false } });
    updateProfile({
      ...(result.newGems !== undefined ? { gems: result.newGems } : {}),
      ...(result.newBalance !== undefined ? { balance_ovk: result.newBalance } : {}),
      ...(result.vipUntil !== undefined ? { vip_until: result.vipUntil } : {}),
    });
    void refreshProfile();
    void loadHistory();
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

  return (
    <div className="dn-page">
      <div className="dn-head">
        <div className="flex items-center gap-3">
          <span className="px-icon !w-10 !h-10">
            <PixelGem size={22} />
          </span>
          <div>
            <h1 className="px-title text-[12px] md:text-[14px]">Донат</h1>
            <p className="text-dark-muted text-xs mt-1">Пополнение только через промокоды</p>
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
              onClick={() => {
                setTab(t.key);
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

      {tab === "promo" && (
        <div className="space-y-4">
          <div className="dn-promo-hero">
            <div className="px-label">Введите промокод, чтобы получить награду</div>
            <form className="dn-promo" onSubmit={handlePromo}>
              <input
                className="dn-input"
                value={promo}
                onChange={(e) => setPromo(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
                placeholder="ПРОМОКОД"
                maxLength={32}
                aria-label="Промокод"
                autoComplete="off"
              />
              <button type="submit" className="px-btn px-btn-gold px-btn-md" disabled={busy !== null || promo.trim().length < 3}>
                {busy === "promo" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ticket className="w-4 h-4" />}
                Активировать
              </button>
            </form>
            <div className="dn-promo-perks">
              {PERKS.map((p) => (
                <div key={p.sprite} className="dn-promo-perk">
                  <RewardSprite type={p.sprite} size={24} />
                  <span>{p.text}</span>
                </div>
              ))}
            </div>
          </div>

          {success && (
            <div className="dn-promo-result" role="status">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-px-green" />
                <span className="dn-promo-result-title">
                  Промокод {success.code} активирован{success.title ? ` — ${success.title}` : ""}
                </span>
              </div>
              <div className="dn-promo-grants">
                {grantItems(success.grant).map((g) => (
                  <span key={g.text} className="dn-promo-grant">
                    <RewardSprite type={g.sprite} size={28} />
                    {g.text}
                  </span>
                ))}
              </div>
              {success.grant.season_pass && (
                <Link href="/pass" className="px-btn px-btn-purple px-btn-sm w-fit">
                  <Crown className="w-4 h-4" />
                  Открыть пропуск
                </Link>
              )}
            </div>
          )}

          {isVipActive(vipUntil) && (
            <div className="dn-note">VIP активен до {new Date(vipUntil as string).toLocaleString("ru-RU")}.</div>
          )}

          {history.length > 0 && (
            <div className="mission-card">
              <div className="px-label mb-2">Мои промокоды</div>
              <ul className="dn-promo-history">
                {history.map((h) => (
                  <li key={h.code} className="flex flex-wrap gap-2">
                    <span className="font-mono text-px-text">{h.code}</span>
                    <span>{new Date(h.activated_at).toLocaleDateString("ru-RU")}</span>
                    {h.grant && <span>{promoGrantParts(h.grant).join(" · ")}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {tab === "boosters" && (
        <div className="dn-grid">
          {GEM_BOOSTERS.map((b) => (
            <div key={b.kind} className="dn-card">
              <div className="dn-card-art">
                <RewardSprite type={b.kind === "parts_pack" ? "parts" : "booster"} size={40} />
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
    </div>
  );
}
