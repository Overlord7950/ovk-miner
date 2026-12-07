"use client";

import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { useSfx } from "@/hooks/useSfx";
import { formatOVK } from "@/lib/utils";
import { formatOfflineTime } from "@/lib/game/offline";
import { Moon } from "lucide-react";

/** Отчёт о добыче за время отсутствия игрока (считается на сервере) */
export function OfflineEarningsModal() {
  const { offlineReport, dismissOfflineReport } = useGame();
  const { settings } = useSettings();
  const sfx = useSfx();

  if (!offlineReport || !settings.offlineNotifications) return null;

  const close = () => {
    sfx("coin");
    dismissOfflineReport();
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
            Пока вас не было ({formatOfflineTime(offlineReport.minutes)}), майнеры продолжали работать:
          </p>
          <div className="flex items-center justify-center gap-2">
            <span className="px-coin px-coin-lg" aria-hidden />
            <span className="px-balance-value">+{formatOVK(offlineReport.earnings)}</span>
            <span className="px-label">OVK</span>
          </div>
          <p className="text-[11px] text-dark-muted">
            Офлайн-добыча идёт на 50% мощности, максимум 24 часа.
          </p>
          <button className="px-btn px-btn-primary px-btn-md w-full" onClick={close}>
            Забрать
          </button>
        </div>
      </div>
    </div>
  );
}
