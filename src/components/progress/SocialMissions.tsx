"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Gift, Loader2 } from "lucide-react";
import { useGame } from "@/context/GameContext";
import { useSfx } from "@/hooks/useSfx";
import { claimSocialMission, getSocialMissions, openSocialMission } from "@/actions/social";
import { SOCIAL_CLAIM_DELAY_MS, socialPlatformLabel, type ISocialMission, type TSocialPlatform } from "@/lib/game/social";
import { cn, formatOVK } from "@/lib/utils";

const PLATFORM_COLORS: Record<TSocialPlatform, string> = {
  telegram: "#2aa3e0",
  youtube: "#ff3b3b",
  x: "#e6e6e6",
  discord: "#7289ff",
  tiktok: "#ff4fd8",
  other: "#3ee07a",
};

const PLATFORM_GLYPH: Record<TSocialPlatform, string> = {
  telegram: "TG",
  youtube: "YT",
  x: "X",
  discord: "DC",
  tiktok: "TT",
  other: "★",
};

export function SocialMissions() {
  const { updateProfile } = useGame();
  const sfx = useSfx();
  const [missions, setMissions] = useState<ISocialMission[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    const res = await getSocialMissions();
    setMissions(res.missions);
    setError(res.error ?? null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const open = async (m: ISocialMission) => {
    sfx("click");
    if (m.openedAt) return;
    const res = await openSocialMission(m.id);
    if (res.success) {
      setMissions((prev) => prev?.map((x) => (x.id === m.id ? { ...x, openedAt: res.openedAt ?? new Date().toISOString() } : x)) ?? prev);
    } else {
      setNote({ ok: false, text: res.message });
    }
  };

  const claim = async (m: ISocialMission) => {
    if (busyId !== null) return;
    setBusyId(m.id);
    setNote(null);
    const res = await claimSocialMission(m.id);
    setBusyId(null);
    setNote({ ok: res.success, text: res.message });
    if (res.success) {
      sfx("block");
      const updates: { balance_ovk?: number; gems?: number } = {};
      if (typeof res.newBalance === "number") updates.balance_ovk = res.newBalance;
      if (typeof res.newGems === "number") updates.gems = res.newGems;
      if (Object.keys(updates).length > 0) updateProfile(updates);
      setMissions((prev) => prev?.map((x) => (x.id === m.id ? { ...x, claimedAt: new Date().toISOString() } : x)) ?? prev);
    } else {
      sfx("error");
    }
  };

  if (missions === null && !error) return <Loader2 className="w-5 h-5 animate-spin mx-auto" />;

  return (
    <div className="flex flex-col gap-2">
      <p className="rating-prize-note">
        Одноразовые задания: откройте ссылку, выполните действие и вернитесь за наградой. Каждое задание можно выполнить один раз.
      </p>
      {error && <p className="text-xs text-px-red">{error}</p>}
      {note && <p className={cn("text-xs", note.ok ? "text-px-green" : "text-px-red")}>{note.text}</p>}
      {missions && missions.length === 0 && !error && <p className="text-xs text-dark-muted">Сейчас заданий нет</p>}
      {missions?.map((m) => {
        const openedMs = m.openedAt ? Date.parse(m.openedAt) : null;
        const wait = openedMs !== null ? Math.max(0, Math.ceil((openedMs + SOCIAL_CLAIM_DELAY_MS - now) / 1000)) : null;
        const done = Boolean(m.claimedAt);
        return (
          <div key={m.id} className={cn("mission-card social-card", done && "social-card-done")}>
            <span className="social-badge" style={{ background: PLATFORM_COLORS[m.platform] }} aria-hidden="true">
              {PLATFORM_GLYPH[m.platform]}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-bold text-px-text truncate">{m.title}</div>
              <div className="px-label">{socialPlatformLabel(m.platform)}</div>
              {m.description && <div className="text-[11px] text-px-muted mt-0.5">{m.description}</div>}
              <div className="flex flex-wrap gap-1 mt-1">
                {m.rewardOvk > 0 && <span className="social-reward text-px-yellow">+{formatOVK(m.rewardOvk)} OVK</span>}
                {m.rewardGems > 0 && <span className="social-reward text-px-cyan">+{m.rewardGems} Gems</span>}
                {m.rewardPassExp > 0 && <span className="social-reward text-px-purple">+{m.rewardPassExp} Pass EXP</span>}
              </div>
            </div>
            <div className="social-actions">
              {done ? (
                <span className="social-done">
                  <CheckCircle2 className="w-4 h-4" /> Выполнено
                </span>
              ) : (
                <>
                  <a
                    href={m.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-btn px-btn-secondary px-btn-sm"
                    onClick={() => void open(m)}
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Перейти
                  </a>
                  <button
                    type="button"
                    className="px-btn px-btn-gold px-btn-sm"
                    disabled={openedMs === null || (wait ?? 0) > 0 || busyId !== null}
                    onClick={() => void claim(m)}
                  >
                    <Gift className="w-3.5 h-3.5" />
                    {busyId === m.id ? "…" : openedMs === null ? "Награда" : (wait ?? 0) > 0 ? `${wait} c` : "Забрать"}
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
