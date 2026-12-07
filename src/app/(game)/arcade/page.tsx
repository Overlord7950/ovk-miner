"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useGame } from "@/context/GameContext";
import { useSfx } from "@/hooks/useSfx";
import {
  ARCADE_GAMES,
  getActiveBoosts,
  formatCountdown,
  MAX_BOOST_PER_RUN,
} from "@/lib/game/arcade";
import { MAX_BOOST_PERCENT } from "@/lib/game/economy";
import { getBestScore } from "@/lib/game/local-save";
import { Gamepad2, Trophy, Zap, Clock, Loader2, Play } from "lucide-react";

const GAME_ART: Record<string, string> = {
  stacker: "arcade-art-stacker",
  catcher: "arcade-art-catcher",
};

export default function ArcadeHubPage() {
  const { user, isLoading, stats, boosts } = useGame();
  const router = useRouter();
  const sfx = useSfx();
  const [now, setNow] = useState(() => Date.now());
  const [bests, setBests] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!isLoading && !user) router.push("/login");
  }, [user, isLoading, router]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const result: Record<string, number> = {};
    for (const key of Object.keys(ARCADE_GAMES)) result[key] = getBestScore(key);
    setBests(result);
  }, []);

  if (isLoading || !user) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-px-green" />
      </div>
    );
  }

  const active = getActiveBoosts(boosts, now);
  const total = stats?.boostPercent ?? 0;

  return (
    <div className="container mx-auto px-3 md:px-4 py-4 md:py-6 space-y-4">
      <div className="flex items-center gap-3">
        <div className="px-icon !w-10 !h-10 md:!w-12 md:!h-12" style={{ "--px-icon": "var(--px-yellow-dk)" } as React.CSSProperties}>
          <Gamepad2 className="w-5 h-5 md:w-6 md:h-6" />
        </div>
        <div>
          <h1 className="px-title text-[12px] md:text-[14px]">Аркадный зал</h1>
          <p className="text-dark-muted text-xs md:text-sm mt-1">
            Играйте — получайте до +{MAX_BOOST_PER_RUN}% мощности за забег на 24 часа
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_320px] gap-4">
        <div className="grid sm:grid-cols-2 gap-4">
          {Object.values(ARCADE_GAMES).map((game) => (
            <div key={game.key} className="px-panel flex flex-col">
              <div className={`arcade-art ${GAME_ART[game.key]}`} aria-hidden>
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="p-3 flex-1 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="px-title text-[10px]">{game.title}</span>
                  <span className="flex items-center gap-1 px-label">
                    <Trophy className="w-3 h-3 text-px-yellow" />
                    {bests[game.key] ?? 0}
                  </span>
                </div>
                <p className="text-xs text-dark-muted">{game.tagline}</p>
                <p className="px-label">{game.controls}</p>
                <p className="text-[10px] text-dark-muted">
                  {game.durationSeconds ? `Раунд ${game.durationSeconds} сек · ` : ""}
                  {game.targetScore} очков = максимальный буст
                </p>
                <Link
                  href={`/arcade/${game.key}`}
                  className="px-btn px-btn-primary px-btn-md mt-auto"
                  onClick={() => sfx("click")}
                >
                  <Play className="w-4 h-4" />
                  Играть
                </Link>
              </div>
            </div>
          ))}
        </div>

        <aside className="px-panel h-fit">
          <div className="px-panel-head">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-px-yellow" />
              <span className="px-title text-[9px]">Активные бусты</span>
            </div>
            <span className="font-pixel text-[9px] text-px-yellow">
              +{total.toFixed(2)}%
            </span>
          </div>
          <div className="p-3 space-y-2">
            <div className="px-bar">
              <div
                className="px-bar-fill"
                style={{ width: `${(total / MAX_BOOST_PERCENT) * 100}%`, "--bar-color": "var(--px-yellow)" } as React.CSSProperties}
              />
            </div>
            <p className="px-label text-center">Лимит: +{MAX_BOOST_PERCENT}%</p>

            {active.length === 0 ? (
              <p className="text-xs text-dark-muted text-center py-4">
                Бустов нет. Сыграйте в мини-игру!
              </p>
            ) : (
              <ul className="space-y-2 max-h-72 overflow-y-auto">
                {active.map((b) => (
                  <li key={b.id} className="px-stat flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        {ARCADE_GAMES[b.game_key as keyof typeof ARCADE_GAMES]?.title ?? b.game_key}
                      </div>
                      <div className="px-label">★ {b.score}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-pixel text-[9px] text-px-yellow">+{b.boost_percent.toFixed(2)}%</div>
                      <div className="flex items-center gap-1 px-label">
                        <Clock className="w-3 h-3" />
                        {formatCountdown(new Date(b.boost_expires_at).getTime() - now)}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
