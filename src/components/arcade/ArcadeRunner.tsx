"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useGame } from "@/context/GameContext";
import { useSfx } from "@/hooks/useSfx";
import { startArcadeSession, finishArcadeSession } from "@/actions/arcade";
import { ARCADE_GAMES, previewBoostPercent, type ArcadeGameKey } from "@/lib/game/arcade";
import { getBestScore, submitBestScore } from "@/lib/game/local-save";
import { StackerGame } from "./StackerGame";
import { CatcherGame } from "./CatcherGame";
import type { ArcadeFinishResult } from "@/types/game";
import { Play, RotateCcw, ArrowLeft, Building2, Trophy, Zap, Loader2 } from "lucide-react";

type Phase = "idle" | "starting" | "countdown" | "playing" | "finishing" | "result";

const COUNTDOWN_SECONDS = 3;

export function ArcadeRunner({ gameKey }: { gameKey: ArcadeGameKey }) {
  const cfg = ARCADE_GAMES[gameKey];
  const { refreshBoosts } = useGame();
  const sfx = useSfx();

  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(cfg.durationSeconds ?? 0);
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const [result, setResult] = useState<ArcadeFinishResult | null>(null);
  const [best, setBest] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [runId, setRunId] = useState(0);
  const sessionRef = useRef<string | null>(null);

  useEffect(() => {
    setBest(getBestScore(gameKey));
  }, [gameKey]);

  // Обратный отсчёт перед стартом
  useEffect(() => {
    if (phase !== "countdown") return;
    if (countdown <= 0) {
      sfx("perfect");
      setPhase("playing");
      return;
    }
    sfx("click");
    const id = setTimeout(() => setCountdown((c) => c - 1), 800);
    return () => clearTimeout(id);
  }, [phase, countdown, sfx]);

  const start = async () => {
    setError(null);
    setResult(null);
    setIsNewBest(false);
    setPhase("starting");
    const res = await startArcadeSession(gameKey);
    if (!res.success || !res.sessionId) {
      sfx("error");
      setError(res.message);
      setPhase("idle");
      return;
    }
    sessionRef.current = res.sessionId;
    setScore(0);
    setTimeLeft(cfg.durationSeconds ?? 0);
    setCountdown(COUNTDOWN_SECONDS);
    setRunId((r) => r + 1);
    setPhase("countdown");
  };

  const handleGameOver = useCallback(
    async (finalScore: number) => {
      const sessionId = sessionRef.current;
      sessionRef.current = null;
      setScore(finalScore);
      setPhase("finishing");

      if (submitBestScore(gameKey, finalScore)) {
        setIsNewBest(true);
        setBest(finalScore);
      }

      if (!sessionId) {
        setPhase("result");
        return;
      }

      const res = await finishArcadeSession(sessionId, finalScore);
      setResult(res);
      if (res.success && (res.boostPercent ?? 0) > 0) {
        sfx("boost");
        await refreshBoosts();
      }
      setPhase("result");
    },
    [gameKey, refreshBoosts, sfx]
  );

  const isRunning = phase === "countdown" || phase === "playing";

  return (
    <div className="max-w-md mx-auto">
      <div className="flex items-center justify-between mb-3">
        <Link href="/arcade" className="px-btn px-btn-secondary px-btn-sm" onClick={() => sfx("click")}>
          <ArrowLeft className="w-3 h-3" />
          Аркада
        </Link>
        <div className="flex items-center gap-1 px-label">
          <Trophy className="w-3 h-3 text-px-yellow" />
          Рекорд: <span className="text-px-yellow">{best}</span>
        </div>
      </div>

      <div className="px-panel">
        <div className="px-panel-head">
          <span className="px-title text-[10px]">{cfg.title}</span>
          <div className="flex items-center gap-3">
            {cfg.durationSeconds && (
              <span className="font-pixel text-[9px] text-px-cyan">⏱ {timeLeft}с</span>
            )}
            <span className="font-pixel text-[9px] text-px-yellow">★ {score}</span>
          </div>
        </div>

        <div className="relative p-2">
          {phase === "playing" || phase === "finishing" || (phase === "result" && runId > 0) ? (
            gameKey === "stacker" ? (
              <StackerGame
                key={runId}
                onScore={setScore}
                onGameOver={handleGameOver}
                sfx={sfx}
              />
            ) : (
              <CatcherGame
                key={runId}
                durationSeconds={cfg.durationSeconds ?? 45}
                onScore={setScore}
                onTime={setTimeLeft}
                onGameOver={handleGameOver}
                sfx={sfx}
              />
            )
          ) : (
            <div className="arcade-canvas-wrap arcade-placeholder">
              <div className="arcade-placeholder-inner">
                {phase === "countdown" ? (
                  <span className="arcade-countdown">{countdown > 0 ? countdown : "GO!"}</span>
                ) : (
                  <>
                    <p className="text-xs text-dark-muted mb-2">{cfg.tagline}</p>
                    <p className="px-label mb-4">{cfg.controls}</p>
                    <button
                      className="px-btn px-btn-primary px-btn-lg"
                      onClick={start}
                      disabled={phase === "starting"}
                    >
                      {phase === "starting" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                      Играть
                    </button>
                    {error && <p className="text-px-red text-xs mt-3">{error}</p>}
                  </>
                )}
              </div>
            </div>
          )}

          {(phase === "finishing" || phase === "result") && (
            <div className="arcade-result">
              <div className="px-panel px-modal">
                <div className="p-4 text-center space-y-3">
                  <p className="px-title text-[11px]">Игра окончена</p>
                  <p className="font-pixel text-[20px] text-px-yellow">{score}</p>
                  {isNewBest && <p className="font-pixel text-[8px] text-px-green">Новый рекорд!</p>}

                  {phase === "finishing" ? (
                    <p className="text-xs text-dark-muted flex items-center justify-center gap-2">
                      <Loader2 className="w-3 h-3 animate-spin" /> Отправка результата...
                    </p>
                  ) : result?.success ? (
                    <div className="space-y-1">
                      <p className={(result.boostPercent ?? 0) > 0 ? "text-px-yellow text-sm" : "text-dark-muted text-xs"}>
                        <Zap className="w-3 h-3 inline mr-1" />
                        {result.message}
                      </p>
                      {result.acceptedScore !== undefined && result.acceptedScore < score && (
                        <p className="text-[10px] text-dark-muted">
                          Засчитано очков: {result.acceptedScore}
                        </p>
                      )}
                      <p className="text-[10px] text-dark-muted">
                        Общий буст: +{(result.totalBoost ?? 0).toFixed(2)}%
                      </p>
                    </div>
                  ) : (
                    <p className="text-px-red text-xs">{result?.message ?? "Результат не сохранён"}</p>
                  )}

                  {phase === "result" && (
                    <div className="flex flex-col gap-2 pt-2">
                      <button className="px-btn px-btn-primary px-btn-md" onClick={start}>
                        <RotateCcw className="w-3 h-3" />
                        Ещё раз
                      </button>
                      <Link href="/office" className="px-btn px-btn-secondary px-btn-sm">
                        <Building2 className="w-3 h-3" />
                        В офис
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {!isRunning && phase !== "result" && (
          <div className="px-3 pb-3 text-center text-[10px] text-dark-muted">
            {cfg.targetScore} очков = +{previewBoostPercent(gameKey, cfg.targetScore)}% мощности на 24 часа
          </div>
        )}
      </div>
    </div>
  );
}
