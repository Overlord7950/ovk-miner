"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Award, Gift, Target, X } from "lucide-react";
import { useProgress } from "@/context/ProgressContext";
import { useSfx } from "@/hooks/useSfx";
import { useSettings } from "@/context/SettingsContext";
import type { TClaimTab } from "@/lib/game/progression";

const KICKERS: Record<TClaimTab, string> = {
  daily: "Миссия дня выполнена",
  weekly: "Миссия недели выполнена",
  monthly: "Миссия месяца выполнена",
  achievements: "Достижение получено",
};

export function ClaimToasts() {
  const { toasts, dismissToast } = useProgress();
  const sfx = useSfx();
  const playedRef = useRef<Set<string>>(new Set());
  const { settings } = useSettings();

  useEffect(() => {
    const fresh = toasts.filter((t) => !playedRef.current.has(t.id));
    if (fresh.length === 0) return;
    fresh.forEach((t) => playedRef.current.add(t.id));
    if (settings.missionToasts) sfx("block");
  }, [toasts, sfx, settings.missionToasts]);

  if (toasts.length === 0 || !settings.missionToasts) return null;

  return (
    <div className="claim-toasts" role="status" aria-live="polite">
      {toasts.map((t) => {
        const isAch = t.tab === "achievements";
        const Icon = isAch ? Award : Target;
        return (
          <div key={t.id} className="claim-toast">
            <Link href={`/missions?tab=${t.tab}`} className="claim-toast-body" onClick={() => dismissToast(t.id)}>
              <span className="claim-toast-icon">
                <Icon className="w-4 h-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="claim-toast-kicker">{KICKERS[t.tab]}</span>
                <span className="claim-toast-title">{t.title}</span>
                <span className="claim-toast-cta">
                  <Gift className="w-3 h-3" />
                  Забрать награду
                </span>
              </span>
            </Link>
            <button type="button" className="claim-toast-close" aria-label="Закрыть" onClick={() => dismissToast(t.id)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
