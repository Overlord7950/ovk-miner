"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Coins, X } from "lucide-react";
import { useGame } from "@/context/GameContext";
import { useSfx } from "@/hooks/useSfx";
import { bufferAlertKey, bufferCycleId } from "@/lib/game/buffer";
import { formatOVKRate } from "@/lib/utils";

export function BufferFullAlert() {
  const { user, buffer } = useGame();
  const sfx = useSfx();
  const [visible, setVisible] = useState(false);
  const userId = user?.id;
  const { ready, isFull, lastClaimAt } = buffer;

  useEffect(() => {
    if (!isFull) {
      setVisible(false);
      return;
    }
    if (!userId || !ready) return;
    const key = bufferAlertKey(userId);
    const cycle = bufferCycleId(lastClaimAt);
    try {
      if (window.localStorage.getItem(key) === cycle) return;
      window.localStorage.setItem(key, cycle);
    } catch {
      return;
    }
    setVisible(true);
    sfx("block");
  }, [userId, ready, isFull, lastClaimAt, sfx]);

  if (!visible) return null;

  return (
    <div className="claim-toasts buffer-toasts" role="status" aria-live="polite">
      <div className="claim-toast buffer-toast">
        <Link href="/office" className="claim-toast-body" onClick={() => setVisible(false)}>
          <span className="claim-toast-icon">
            <Coins className="w-4 h-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="claim-toast-kicker">Буфер офиса заполнен на 100%</span>
            <span className="claim-toast-title">{formatOVKRate(buffer.amount)} OVK ждут сбора</span>
            <span className="claim-toast-cta">Майнеры простаивают — соберите OVK</span>
          </span>
        </Link>
        <button type="button" className="claim-toast-close" aria-label="Закрыть" onClick={() => setVisible(false)}>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
