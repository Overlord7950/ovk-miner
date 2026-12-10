"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Award, CalendarClock, CheckCircle2, Crown, Gift, Loader2, RefreshCw, Share2, Star, Target, Trophy } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useGame } from "@/context/GameContext";
import { useSfx } from "@/hooks/useSfx";
import { cn, formatOVK } from "@/lib/utils";
import {
  ACHIEVEMENTS,
  CYCLE_LABELS,
  MAX_PLAYER_LEVEL,
  formatCountdown,
  getClaimedSet,
  getCounterValue,
  getNextAchievementTier,
  getLevelInfo,
  getMissionsByCycle,
  getNextReset,
  levelUpReward,
  type TMissionCycle,
} from "@/lib/game/progression";
import {
  claimAchievementReward,
  claimLevelReward,
  claimMissionReward,
  getLeaderboard,
  type IBalanceOpResult,
  type ILeaderboardRow,
} from "@/actions/progression";
import { passExpFor } from "@/lib/donate/catalog";
import { LevelBar } from "./LevelBar";
import { PlayerCardModal } from "./PlayerCardModal";
import { SocialMissions } from "./SocialMissions";
import { weeklyPrizeFor } from "@/lib/game/leaderboard";
import { useProgress } from "@/context/ProgressContext";

type TTab = TMissionCycle | "achievements" | "levels" | "rating" | "social";

const TABS: { key: TTab; label: string; icon: typeof Target }[] = [
  { key: "daily", label: "День", icon: CalendarClock },
  { key: "weekly", label: "Неделя", icon: CalendarClock },
  { key: "monthly", label: "Месяц", icon: CalendarClock },
  { key: "achievements", label: "Достижения", icon: Trophy },
  { key: "levels", label: "Уровни", icon: Star },
  { key: "rating", label: "Рейтинг", icon: Crown },
  { key: "social", label: "Социальные", icon: Share2 },
];

function ProgressRow({ value, target }: { value: number; target: number }) {
  const pct = target > 0 ? Math.min(1, value / target) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="px-bar flex-1">
        <div className="px-bar-fill" style={{ width: `${pct * 100}%`, background: pct >= 1 ? "var(--px-green)" : "var(--px-cyan)" }} />
      </div>
      <span className="px-label whitespace-nowrap">
        {formatOVK(Math.min(value, target))}/{formatOVK(target)}
      </span>
    </div>
  );
}

function RewardTag({ ovk, exp, passExp = 0 }: { ovk: number; exp: number; passExp?: number }) {
  return (
    <span className="flex items-center gap-2 flex-wrap">
      {ovk > 0 && <span className="mission-reward text-px-yellow">+{formatOVK(ovk)} OVK</span>}
      {exp > 0 && <span className="mission-reward text-px-purple">+{exp} EXP</span>}
      {passExp > 0 && (
        <span className="mission-reward mission-reward-pass" title="Опыт Сезонного пропуска: начисляется при получении награды, если сезон активен">
          +{passExp} Pass EXP
        </span>
      )}
    </span>
  );
}

export function MissionsBoard() {
  const { profile, claimReward } = useGame();
  const sfx = useSfx();
  const [tab, setTab] = useState<TTab>("daily");
  const { snapshot, error: loadError, loading, counts, refresh, markClaimed } = useProgress();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [rating, setRating] = useState<ILeaderboardRow[] | null>(null);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [cardRank, setCardRank] = useState<number | null>(null);

  const loadRating = useCallback(async () => {
    try {
      const res = await getLeaderboard();
      setRating(res.rows);
      setRatingError(res.error ?? null);
    } catch {
      setRatingError("Ошибка соединения");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const requested = new URLSearchParams(window.location.search).get("tab");
    if (requested && TABS.some((t) => t.key === requested)) setTab(requested as TTab);
  }, [refresh]);

  useEffect(() => {
    if (tab === "rating") void loadRating();
  }, [tab, loadRating]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const claimed = useMemo(() => getClaimedSet(snapshot), [snapshot]);

  const counterValue = (period: string, counter: string) => getCounterValue(snapshot, period, counter);

  const runClaim = async (
    key: string,
    reward: { key: string; period: string },
    op: () => Promise<IBalanceOpResult>
  ) => {
    if (busyKey) return;
    setBusyKey(key);
    setNotice(null);
    try {
      const result = await claimReward(op);
      sfx(result.success ? "block" : "error");
      setNotice({ ok: result.success, text: result.message });
      if (result.success || result.message === "Награда уже получена") markClaimed(reward.key, reward.period);
      void refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const exp = Number(snapshot?.exp ?? profile?.exp ?? 0);
  const levelInfo = getLevelInfo(exp);
  const level = Math.max(levelInfo.level, Number(snapshot?.level ?? profile?.player_level ?? 1));

  const renderCycle = (cycle: TMissionCycle) => {
    const period = snapshot?.periods[cycle] ?? "";
    const resetIn = getNextReset(cycle, new Date(now)).getTime() - now;
    const missions = getMissionsByCycle(cycle);
    return (
      <div className="flex flex-col gap-3">
        <div className="mission-reset">
          <RefreshCw className="w-3.5 h-3.5" />
          <span className="px-label">{CYCLE_LABELS[cycle]} · сброс через</span>
          <span className="font-pixel text-[10px] text-px-cyan">{formatCountdown(resetIn)}</span>
        </div>
        {missions.map((m) => {
          const value = counterValue(period, m.counter);
          const done = value >= m.target;
          const isClaimed = claimed.has(`mission:${m.key}@${period}`);
          return (
            <div
              key={m.key}
              className={cn(
                "mission-card",
                done && "mission-card-done",
                done && !isClaimed && "mission-card-ready",
                isClaimed && "mission-card-claimed"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-px-text">{m.title}</div>
                  <RewardTag ovk={m.rewardOvk} exp={m.rewardExp} passExp={passExpFor(m.cycle)} />
                </div>
                {isClaimed ? (
                  <span className="mission-claimed">
                    <CheckCircle2 className="w-4 h-4" /> Получено
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant={done ? "gold" : "secondary"}
                    disabled={!done || !!busyKey}
                    isLoading={busyKey === m.key}
                    className={cn(done && "mission-claim-btn")}
                    onClick={() =>
                      void runClaim(m.key, { key: `mission:${m.key}`, period }, () => claimMissionReward(m.key))
                    }
                  >
                    <Gift className="w-3.5 h-3.5" />
                    Забрать
                  </Button>
                )}
              </div>
              <div className="mt-2">
                <ProgressRow value={value} target={m.target} />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderAchievements = () => (
    <div className="grid md:grid-cols-2 gap-3">
      {ACHIEVEMENTS.map((a) => {
        const value = Number(snapshot?.metrics[a.metric] ?? 0);
        const tiersClaimed = a.tiers.filter((_, i) => claimed.has(`ach:${a.key}:${i + 1}@all`)).length;
        const nextIndex = getNextAchievementTier(a, claimed);
        const tier = nextIndex >= 0 ? a.tiers[nextIndex] : null;
        const ready = tier !== null && value >= tier.target;
        const key = `ach-${a.key}`;
        return (
          <div key={a.key} className={cn("mission-card", ready && "mission-card-done mission-card-ready")}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-px-yellow" />
                  <span className="text-sm font-bold text-px-text">{a.title}</span>
                </div>
                <div className="text-[11px] text-dark-muted mt-0.5">{a.description}</div>
              </div>
              <div className="ach-stars" aria-label={`Ступень ${tiersClaimed} из ${a.tiers.length}`}>
                {a.tiers.map((_, i) => (
                  <span key={i} className={cn("ach-star", i < tiersClaimed && "ach-star-on")} />
                ))}
              </div>
            </div>
            {tier ? (
              <>
                <div className="mt-2">
                  <ProgressRow value={value} target={tier.target} />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="px-label">Ступень {nextIndex + 1}/{a.tiers.length}</span>
                  <RewardTag ovk={tier.rewardOvk} exp={tier.rewardExp} passExp={passExpFor("achievement")} />
                  <Button
                    size="sm"
                    variant={ready ? "gold" : "secondary"}
                    disabled={!ready || !!busyKey}
                    isLoading={busyKey === key}
                    className={cn(ready && "mission-claim-btn")}
                    onClick={() =>
                      void runClaim(key, { key: `ach:${a.key}:${nextIndex + 1}`, period: "all" }, () =>
                        claimAchievementReward(a.key, nextIndex + 1)
                      )
                    }
                  >
                    <Gift className="w-3.5 h-3.5" />
                    Забрать
                  </Button>
                </div>
              </>
            ) : (
              <div className="mission-claimed mt-2">
                <CheckCircle2 className="w-4 h-4" /> Все ступени пройдены
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const renderLevels = () => {
    const pending = Array.from({ length: Math.max(0, level - 1) }, (_, i) => i + 2).filter(
      (l) => !claimed.has(`level:${l}@all`)
    );
    const upcoming = Array.from({ length: 5 }, (_, i) => level + 1 + i).filter((l) => l <= MAX_PLAYER_LEVEL);
    return (
      <div className="flex flex-col gap-4">
        <LevelBar exp={exp} level={level} />
        <div className="mission-card">
          <div className="px-label mb-2">Как получать EXP</div>
          <ul className="text-[11px] text-dark-muted grid sm:grid-cols-2 gap-1">
            <li>Покупка майнера: 10 + 5 × тир</li>
            <li>Покупка генератора: 15</li>
            <li>Прокачка: 20 × новый уровень</li>
            <li>Слияние майнеров: 40</li>
            <li>Сбор OVK: 5 + бонус за сумму</li>
            <li>Миссии и достижения (+ Pass EXP сезона)</li>
          </ul>
        </div>
        <div className="mission-card">
          <div className="px-label mb-2">Награды за уровни</div>
          {pending.length === 0 ? (
            <p className="text-[11px] text-dark-muted">Все доступные награды получены</p>
          ) : (
            <div className="flex flex-col gap-2">
              {pending.slice(0, 10).map((l) => (
                <div key={l} className="flex items-center justify-between gap-2">
                  <span className="text-sm text-px-text">Уровень {l}</span>
                  <RewardTag ovk={levelUpReward(l)} exp={0} />
                  <Button
                    size="sm"
                    variant="gold"
                    disabled={!!busyKey}
                    isLoading={busyKey === `level-${l}`}
                    onClick={() => void runClaim(`level-${l}`, { key: `level:${l}`, period: "all" }, () => claimLevelReward(l))}
                  >
                    <Gift className="w-3.5 h-3.5" />
                    Забрать
                  </Button>
                </div>
              ))}
              {pending.length > 10 && <span className="px-label">И ещё {pending.length - 10}…</span>}
            </div>
          )}
        </div>
        <div className="mission-card">
          <div className="px-label mb-2">Следующие уровни</div>
          <div className="flex flex-col gap-1">
            {upcoming.map((l) => (
              <div key={l} className="flex items-center justify-between text-[11px]">
                <span className="text-px-text">Уровень {l}</span>
                <span className="text-dark-muted">награда {formatOVK(levelUpReward(l))} OVK</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderRating = () => (
    <div className="flex flex-col gap-2">
      <p className="rating-prize-note">Топ-10 каждую неделю получают Gems: 1 место 500, 2 — 300, 3 — 200, 4–5 — 100, 6–10 — 50. Нажмите на игрока, чтобы открыть карточку.</p>
      {ratingError && <p className="text-xs text-px-red">{ratingError}</p>}
      {rating === null && !ratingError && <Loader2 className="w-5 h-5 animate-spin mx-auto" />}
      {rating?.map((r) => (
        <button
          key={`${r.rank}-${r.username}`}
          type="button"
          className={cn("rating-row rating-row-btn", r.isMe && "rating-row-me")}
          onClick={() => {
            sfx("click");
            setCardRank(r.rank);
          }}
          title="Открыть карточку игрока"
        >
          <span className={cn("rating-rank", r.rank <= 3 && `rating-rank-${r.rank}`)}>#{r.rank}</span>
          <span className="flex-1 min-w-0 truncate text-sm text-px-text">
            {r.username}
            {r.isMe && <span className="px-label ml-2">это вы</span>}
          </span>
          <span className="font-pixel text-[9px] text-px-yellow">LV {r.level}</span>
          <span className="px-label w-20 text-right rating-exp">{formatOVK(r.exp)} EXP</span>
          {weeklyPrizeFor(r.rank) > 0 && <span className="rating-prize">+{weeklyPrizeFor(r.rank)}💎</span>}
        </button>
      ))}
      {cardRank !== null && <PlayerCardModal rank={cardRank} onClose={() => setCardRank(null)} />}
      {rating && rating.length === 0 && <p className="text-xs text-dark-muted">Пока никого нет</p>}
    </div>
  );

  return (
    <div className="px-panel">
      <div className="px-panel-head">
        <div className="flex items-center gap-2">
          <span className="px-icon" style={{ "--px-icon": "var(--px-purple-dk)" } as React.CSSProperties}>
            <Target className="w-4 h-4" />
          </span>
          <span className="px-title text-[10px]">Миссии и достижения</span>
        </div>
        <span className="font-pixel text-[9px] text-px-yellow">LV {level}</span>
      </div>

      <div className="flex flex-wrap gap-1 p-2 border-b-[3px] border-[var(--px-outline)] bg-[var(--px-bg)]">
        {TABS.map(({ key, label, icon: Icon }) => {
          const ready = key in counts ? counts[key as keyof typeof counts] : 0;
          return (
            <button
              key={key}
              type="button"
              className={cn("px-tab relative", tab === key && "px-tab-active", ready > 0 && "px-tab-claim")}
              onClick={() => setTab(key)}
              title={ready > 0 ? `Готово к получению: ${ready}` : undefined}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
              {ready > 0 && <span className="px-claim-badge">{ready}</span>}
            </button>
          );
        })}
      </div>

      <div className="p-3 md:p-4">
        {notice && (
          <div className={cn("px-panel p-3 text-xs mb-3", notice.ok ? "text-px-green" : "text-px-red")} role="status">
            {notice.text}
          </div>
        )}
        {loadError && tab !== "rating" && tab !== "social" ? (
          <div className="text-xs text-px-red">{loadError}</div>
        ) : !snapshot && tab !== "rating" && tab !== "social" ? (
          <Loader2 className="w-5 h-5 animate-spin mx-auto" />
        ) : (
          <>
            {(tab === "daily" || tab === "weekly" || tab === "monthly") && renderCycle(tab)}
            {tab === "achievements" && renderAchievements()}
            {tab === "levels" && renderLevels()}
            {tab === "rating" && renderRating()}
            {tab === "social" && <SocialMissions />}
          </>
        )}
      </div>
    </div>
  );
}
