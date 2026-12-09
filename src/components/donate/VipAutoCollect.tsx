"use client";

import { useEffect, useRef } from "react";
import { useGame } from "@/context/GameContext";
import { VIP_AUTO_COLLECT_FILL, isVipActive } from "@/lib/donate/catalog";

const CHECK_MS = 20_000;
const MIN_GAP_MS = 60_000;

export function VipAutoCollect() {
  const { user, profile, buffer, claimEarnings } = useGame();
  const lastRef = useRef(0);
  const stateRef = useRef({ buffer, claimEarnings });
  stateRef.current = { buffer, claimEarnings };
  const vip = isVipActive(profile?.vip_until);

  useEffect(() => {
    if (!user || !vip) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const { buffer: b, claimEarnings: claim } = stateRef.current;
      if (!b.ready || !b.claimable || b.syncing) return;
      if (b.fill < VIP_AUTO_COLLECT_FILL && !b.isFull) return;
      if (Date.now() - lastRef.current < MIN_GAP_MS) return;
      lastRef.current = Date.now();
      void claim();
    }, CHECK_MS);
    return () => window.clearInterval(id);
  }, [user, vip]);

  return null;
}
