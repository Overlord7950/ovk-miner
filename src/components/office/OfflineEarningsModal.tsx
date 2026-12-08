"use client";

import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { useSfx } from "@/hooks/useSfx";
import { formatOVK } from "@/lib/utils";
import { formatOfflineTime } from "@/lib/game/offline";
import { BUFFER_CAP_MINUTES, MINER_BUFFER_MINUTES } from "@/lib/game/buffer";
import { Moon } from "lucide-react";
import { useState } from "react";

export function OfflineEarningsModal() {
  const { offlineReport, dismissOfflineReport, claimEarnings, buffer } = useGame();
  const { settings } = useSettings();
  const sfx = useSfx();
  const [claiming, setClaiming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!offlineReport || !settings.offlineNotifications) return null;

  const close = () => {
    dismissOfflineReport();
  };

  const claim = async () => {
    if (claiming || !buffer.claimable) return;
    setClaiming(true);
    const result = await claimEarnings();
    setClaiming(false);
    if (result.success) {
      sfx("coin");
      setMessage(null);
      dismissOfflineReport();
    } else {
      sfx("error");
      setMessage(result.message);
    }
  };

  return (
    <div className="px-modal-backdrop" onClick={close} role="dialog" aria-modal="true">
      <div className="px-panel px-modal" onClick={(e) => e.stopPropagation()}>
        <div className="px-panel-head">
          <div className="flex items-center gap-2">
            <span className="px-icon" style={{ "--px-icon": "var(--px-purple)" } as React.CSSProperties}>
              <Moon className="w-4 h-4" />
            </span>
            <span className="px-title text-[10px]">С возвращением!</span>
          </div>
        </div>
        <div className="p-4 text-center space-y-3">
          <p className="text-sm text-dark-muted">
            Пока вас не было ({formatOfflineTime(offlineReport.minutes)}), майнеры наполняли буфер офиса:
          </p>
          <div className="flex items-center justify-center gap-2">
            <span className="px-coin px-coin-lg" aria-hidden />
            <span className="px-balance-value">+{formatOVK(offlineReport.earnings)}</span>
            <span className="px-label">OVK</span>
          </div>
          <p className="text-[11px] text-dark-muted">
            {buffer.perMiner
              ? `У каждого майнера свой буфер (~${Math.round(MINER_BUFFER_MINUTES / 6) / 10} ч добычи). Освобождение даёт EXP по тиру и прокачке.`
              : `Буфер вмещает до ${BUFFER_CAP_MINUTES / 60} часов добычи. Сбор начисляет EXP по тиру майнеров.`}
          </p>
          <p className="text-[11px] text-dark-muted" aria-live="polite">
            {!buffer.ready
              ? "Синхронизация буфера…"
              : buffer.claimable
              ? `В буфере: ${formatOVK(buffer.amount)} OVK (${Math.round(buffer.fill * 100)}%) · ${
                  buffer.claimExp > 0
                    ? buffer.perMiner
                      ? `+${buffer.claimExp} EXP`
                      : `+${buffer.claimExp} EXP (средний тир ${buffer.avgTier.toFixed(1)})`
                    : buffer.perMiner
                    ? "EXP растёт с заполнением буферов"
                    : "EXP начисляется не чаще раза в 30 сек"
                }`
              : "Буфер пуст — собирать пока нечего."}
          </p>
          {message && <p className="text-[11px] text-red-400">{message}</p>}
          <button
            className="px-btn px-btn-primary px-btn-md w-full"
            onClick={() => void claim()}
            disabled={claiming || !buffer.claimable}
          >
            {claiming ? "Сбор..." : buffer.perMiner ? "Собрать всё" : "Собрать из буфера"}
          </button>
          <button className="px-btn px-btn-md w-full" onClick={close}>
            Позже
          </button>
        </div>
      </div>
    </div>
  );
}
