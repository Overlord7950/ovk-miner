"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Coins, X } from "lucide-react";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { useSfx } from "@/hooks/useSfx";
import { bufferAlertKey, bufferCycleId, minerAlertKey, minerCycleId } from "@/lib/game/buffer";
import { formatOVKRate } from "@/lib/utils";

const MAX_SEEN = 200;

interface IAlertMessage {
  kicker: string;
  title: string;
  amount: number;
}

function readSeen(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function BufferFullAlert() {
  const { user, buffer, minerBuffers, userMiners } = useGame();
  const { settings } = useSettings();
  const sfx = useSfx();
  const [message, setMessage] = useState<IAlertMessage | null>(null);
  const userId = user?.id;
  const { ready, isFull, lastClaimAt, perMiner } = buffer;
  const { bufferAlerts, systemNotifications } = settings;

  const fullCycles = useMemo(() => {
    if (!perMiner) return [];
    return Object.entries(minerBuffers)
      .filter(([, v]) => v.isFull && v.rate > 0)
      .map(([id, v]) => ({ id, cycle: minerCycleId(id, v.lastReleaseAt), amount: v.amount }));
  }, [perMiner, minerBuffers]);
  const fullSignature = fullCycles.map((c) => c.cycle).join("|");

  const latest = useRef({ fullCycles, userMiners, amount: buffer.amount, sfx });
  latest.current = { fullCycles, userMiners, amount: buffer.amount, sfx };

  useEffect(() => {
    const { fullCycles: cycles, userMiners: owned, amount, sfx: play } = latest.current;
    if (!bufferAlerts) {
      setMessage(null);
      return;
    }
    if (!userId || !ready) return;
    if (perMiner) {
      if (cycles.length === 0) {
        setMessage(null);
        return;
      }
      const key = minerAlertKey(userId);
      const seen = readSeen(key);
      const fresh = cycles.filter((c) => !seen.includes(c.cycle));
      if (fresh.length === 0) return;
      try {
        window.localStorage.setItem(key, JSON.stringify([...seen, ...fresh.map((c) => c.cycle)].slice(-MAX_SEEN)));
      } catch {
        return;
      }
      const first = owned.find((um) => um.id === fresh[0].id);
      const name = first ? `#${first.miner_id} ${first.miner?.name ?? "Майнер"}` : "Майнер";
      const total = fresh.reduce((sum, c) => sum + c.amount, 0);
      setMessage({
        kicker: fresh.length > 1 ? `Буфер заполнен у ${fresh.length} майнеров` : "Буфер майнера заполнен",
        title: fresh.length > 1 ? `${name} и ещё ${fresh.length - 1}` : name,
        amount: total,
      });
      play("block");
      if (
        systemNotifications &&
        document.hidden &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification("OVK Miner", {
            body: `${name}: буфер полон, освободите ${formatOVKRate(total)} OVK`,
            tag: "ovk-buffer",
          });
        } catch {}
      }
      return;
    }
    if (!isFull) {
      setMessage(null);
      return;
    }
    const key = bufferAlertKey(userId);
    const cycle = bufferCycleId(lastClaimAt);
    try {
      if (window.localStorage.getItem(key) === cycle) return;
      window.localStorage.setItem(key, cycle);
    } catch {
      return;
    }
    setMessage({ kicker: "Буфер офиса заполнен на 100%", title: "Майнеры простаивают", amount });
    play("block");
  }, [userId, ready, isFull, lastClaimAt, perMiner, fullSignature, bufferAlerts, systemNotifications]);

  if (!message) return null;

  return (
    <div className="claim-toasts buffer-toasts" role="status" aria-live="polite">
      <div className="claim-toast buffer-toast">
        <Link href="/office" className="claim-toast-body" onClick={() => setMessage(null)}>
          <span className="claim-toast-icon">
            <Coins className="w-4 h-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="claim-toast-kicker">{message.kicker}</span>
            <span className="claim-toast-title">{message.title}</span>
            <span className="claim-toast-cta">{formatOVKRate(message.amount)} OVK ждут — нажмите «Освободить»</span>
          </span>
        </Link>
        <button type="button" className="claim-toast-close" aria-label="Закрыть" onClick={() => setMessage(null)}>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
