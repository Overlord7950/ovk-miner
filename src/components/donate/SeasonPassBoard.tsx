"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Crown, Loader2, Lock, Ticket } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGame } from "@/context/GameContext";
import { buySeasonPassWithGems, claimSeasonReward, getDonateCatalog, getSeasonPass } from "@/actions/donate";
import {
  SEASON_LEVELS,
  SEASON_POINTS,
  rewardText,
  seasonLevelFor,
  type IDonatePackage,
  type IPaymentProvider,
  type ISeasonPassView,
} from "@/lib/donate/catalog";
import { PaymentModal } from "./PaymentModal";
import { PixelGem } from "./PixelIcons";

type TNote = { kind: "ok" | "err"; text: string } | null;

export function SeasonPassBoard() {
  const { profile, updateProfile, refreshProfile, refreshMiners } = useGame();
  const [view, setView] = useState<ISeasonPassView | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState<TNote>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [passPkg, setPassPkg] = useState<IDonatePackage | null>(null);
  const [providers, setProviders] = useState<IPaymentProvider[]>([]);
  const [paying, setPaying] = useState(false);

  const load = useCallback(async () => {
    const result = await getSeasonPass();
    if (result.error) setError(result.error);
    else setView(result.data ?? null);
  }, []);

  useEffect(() => {
    void load();
    void getDonateCatalog().then((c) => {
      setProviders(c.providers);
      setPassPkg(c.packages.find((p) => p.type === "season_pass") ?? null);
    });
  }, [load]);

  const season = view?.season ?? null;
  const progress = view?.progress ?? { points: 0, has_vip_pass: false, claimed_free: [], claimed_vip: [] };
  const perLevel = season?.points_per_level ?? 100;
  const level = seasonLevelFor(progress.points, perLevel);
  const intoLevel = level >= SEASON_LEVELS ? perLevel : progress.points - level * perLevel;
  const gems = Number(profile?.gems ?? 0);

  const daysLeft = useMemo(() => {
    if (!season) return 0;
    return Math.max(0, Math.ceil((Date.parse(season.ends_at) - Date.now()) / 86_400_000));
  }, [season]);

  const claim = async (lvl: number, track: "free" | "vip") => {
    const key = `${track}-${lvl}`;
    setBusy(key);
    const result = await claimSeasonReward(lvl, track);
    setBusy(null);
    setNote({ kind: result.success ? "ok" : "err", text: result.message });
    if (result.success) {
      updateProfile({
        ...(result.newGems !== undefined ? { gems: result.newGems } : {}),
        ...(result.newBalance !== undefined ? { balance_ovk: result.newBalance } : {}),
      });
      setView((prev) =>
        prev && prev.progress
          ? {
              ...prev,
              progress: {
                ...prev.progress,
                claimed_free: track === "free" ? [...prev.progress.claimed_free, lvl] : prev.progress.claimed_free,
                claimed_vip: track === "vip" ? [...prev.progress.claimed_vip, lvl] : prev.progress.claimed_vip,
              },
            }
          : prev
      );
      void refreshProfile();
      void refreshMiners();
    }
  };

  const buyWithGems = async () => {
    setBusy("buy");
    const result = await buySeasonPassWithGems();
    setBusy(null);
    setNote({ kind: result.success ? "ok" : "err", text: result.message });
    if (result.success) {
      if (result.newGems !== undefined) updateProfile({ gems: result.newGems });
      void load();
    }
  };

  if (error) {
    return (
      <div className="dn-page">
        <div className="dn-note dn-note-err">{error}</div>
      </div>
    );
  }

  if (!view) {
    return (
      <div className="dn-page flex justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-px-cyan" />
      </div>
    );
  }

  if (!season) {
    return (
      <div className="dn-page">
        <div className="dn-note">Сейчас нет активного сезона. Загляните позже!</div>
      </div>
    );
  }

  const levels = Array.from({ length: SEASON_LEVELS }, (_, i) => i + 1);
  const levelMap = new Map(view.levels.map((l) => [l.level, l]));

  return (
    <div className="dn-page">
      <div className="sp-head">
        <div className="space-y-2 min-w-0">
          <div className="flex items-center gap-3">
            <span className="px-icon !w-10 !h-10" style={{ "--px-icon": "var(--px-purple-dk)" } as React.CSSProperties}>
              <Ticket className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h1 className="px-title text-[11px] md:text-[13px]">{season.title}</h1>
              <p className="text-dark-muted text-xs mt-1">Осталось дней: {daysLeft}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-pixel text-[9px] text-px-green">УР {level}/{SEASON_LEVELS}</span>
            <div className="px-bar flex-1">
              <div className="px-bar-fill" style={{ width: `${Math.min(100, (intoLevel / perLevel) * 100)}%` }} />
            </div>
            <span className="font-pixel text-[8px] text-dark-muted">
              {level >= SEASON_LEVELS ? "MAX" : `${intoLevel}/${perLevel}`}
            </span>
          </div>
          <p className="text-[11px] text-dark-muted">
            Очки: сбор буфера +{SEASON_POINTS.claimBuffer}, миссия +{SEASON_POINTS.mission}, слияние майнеров +{SEASON_POINTS.merge}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          {progress.has_vip_pass ? (
            <span className="dn-vip">
              <Crown className="w-3 h-3" /> VIP-пропуск
            </span>
          ) : (
            <>
              {season.pass_price_gems > 0 && (
                <button
                  type="button"
                  className="px-btn px-btn-purple px-btn-sm"
                  disabled={busy !== null || gems < season.pass_price_gems}
                  onClick={() => void buyWithGems()}
                  title={gems < season.pass_price_gems ? "Недостаточно Gems" : undefined}
                >
                  {busy === "buy" ? <Loader2 className="w-4 h-4 animate-spin" /> : <PixelGem size={12} />}
                  {season.pass_price_gems}
                </button>
              )}
              {passPkg && (
                <button type="button" className="px-btn px-btn-gold px-btn-sm" onClick={() => setPaying(true)}>
                  <Crown className="w-4 h-4" />
                  Купить VIP
                </button>
              )}
            </>
          )}
          <Link href="/donate" className="px-btn px-btn-secondary px-btn-sm">
            <PixelGem size={12} />
            {gems.toLocaleString("ru-RU")}
          </Link>
        </div>
      </div>

      {note && <div className={cn("dn-note", `dn-note-${note.kind}`)}>{note.text}</div>}

      <div className="sp-track-wrap">
        <div className="sp-track" style={{ gridTemplateRows: "22px 1fr 1fr" }}>
          <span className="sp-level" aria-hidden />
          <span className="sp-row-label">Free</span>
          <span className="sp-row-label" style={{ color: "var(--px-purple)" }}>VIP</span>
          {levels.map((lvl) => {
            const row = levelMap.get(lvl);
            const reached = level >= lvl;
            return [
              <span key={`l${lvl}`} className={cn("sp-level", reached && "sp-level-on")}>
                {lvl}
              </span>,
              <RewardCell
                key={`f${lvl}`}
                text={row ? rewardText(row.free_reward_type, row.free_reward_amount) : "—"}
                empty={!row || row.free_reward_type === "none"}
                reached={reached}
                claimed={progress.claimed_free.includes(lvl)}
                locked={false}
                busy={busy === `free-${lvl}`}
                disabled={busy !== null}
                onClaim={() => void claim(lvl, "free")}
              />,
              <RewardCell
                key={`v${lvl}`}
                vip
                text={row ? rewardText(row.vip_reward_type, row.vip_reward_amount) : "—"}
                empty={!row || row.vip_reward_type === "none"}
                reached={reached}
                claimed={progress.claimed_vip.includes(lvl)}
                locked={!progress.has_vip_pass}
                busy={busy === `vip-${lvl}`}
                disabled={busy !== null}
                onClaim={() => void claim(lvl, "vip")}
              />,
            ];
          })}
        </div>
      </div>

      {paying && passPkg && (
        <PaymentModal
          pkg={passPkg}
          providers={providers}
          priceOverride={{ uzs: season.pass_price_uzs, usd: season.pass_price_usd }}
          onClose={() => setPaying(false)}
          onPaid={(message) => {
            setPaying(false);
            setNote({ kind: "ok", text: message });
            void load();
            void refreshProfile();
          }}
        />
      )}
    </div>
  );
}

function RewardCell(props: {
  text: string;
  empty: boolean;
  reached: boolean;
  claimed: boolean;
  locked: boolean;
  busy: boolean;
  disabled: boolean;
  vip?: boolean;
  onClaim: () => void;
}) {
  const { text, empty, reached, claimed, locked, busy, disabled, vip, onClaim } = props;
  return (
    <div className={cn("sp-cell", vip && "sp-cell-vip", (!reached || locked) && !claimed && "sp-cell-locked", claimed && "sp-cell-claimed")}>
      <span className="sp-reward">{text}</span>
      {empty ? null : claimed ? (
        <Check className="w-4 h-4 text-px-green" aria-label="Получено" />
      ) : locked ? (
        <Lock className="w-3 h-3 text-dark-muted" aria-label="Нужен VIP-пропуск" />
      ) : reached ? (
        <button type="button" className="sp-claim" disabled={disabled} onClick={onClaim}>
          {busy ? "..." : "Забрать"}
        </button>
      ) : (
        <Lock className="w-3 h-3 text-dark-muted" aria-label="Уровень не достигнут" />
      )}
    </div>
  );
}
