"use client";

import { useCallback, useEffect, useState } from "react";
import { Crown, Gem, Ticket } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  adminAdjustGems,
  adminGetPlayerDonate,
  adminGrantVip,
  adminSetSeasonPass,
  type IPlayerDonateInfo,
} from "@/actions/admin-donate";
import { isVipActive } from "@/lib/donate/catalog";
import { useAdminFeedback } from "./useAdminFeedback";

export function AdminPlayerDonate({ playerId }: { playerId: string }) {
  const [info, setInfo] = useState<IPlayerDonateInfo | null>(null);
  const [loadError, setLoadError] = useState("");
  const [gems, setGems] = useState("100");
  const [days, setDays] = useState("7");
  const { busy, run, Feedback } = useAdminFeedback();

  const load = useCallback(async () => {
    const res = await adminGetPlayerDonate(playerId);
    if (!res) return;
    if ("error" in res) setLoadError(res.error);
    else setInfo(res);
  }, [playerId]);

  useEffect(() => {
    void load();
  }, [load]);

  const vipActive = isVipActive(info?.vipUntil);

  return (
    <div className="border-t border-gray-700 pt-4 space-y-3">
      <div className="text-xs text-gray-500 uppercase">Донат</div>
      {loadError && <div className="text-red-400 text-sm">{loadError}</div>}
      {info && (
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="text-cyan-400">{info.gems.toLocaleString("ru-RU")} Gems</div>
          <div className={vipActive ? "text-amber-400" : "text-gray-500"}>
            {vipActive ? `VIP до ${new Date(info.vipUntil as string).toLocaleString("ru-RU")}` : "VIP нет"}
          </div>
          <div className={info.hasPass ? "text-purple-400" : "text-gray-500"}>
            {info.hasPass ? "VIP-пропуск активен" : "Без VIP-пропуска"} · {info.seasonPoints} очк.
          </div>
          <div className="text-gray-400">Активировано промокодов: {info.promoActivations}</div>
        </div>
      )}

      <div className="grid grid-cols-[1fr_auto_auto] gap-2 items-end">
        <label className="text-xs text-gray-400">
          Gems (±)
          <input value={gems} onChange={(e) => setGems(e.target.value)} inputMode="numeric" className="mt-1 w-full bg-gray-900 border border-gray-600 px-2 py-1 text-white" />
        </label>
        <Button size="sm" disabled={busy} onClick={() => void run(() => adminAdjustGems(playerId, Math.abs(Number(gems))), load)}>
          <Gem className="w-3 h-3" /> Выдать
        </Button>
        <Button size="sm" variant="danger" disabled={busy} onClick={() => void run(() => adminAdjustGems(playerId, -Math.abs(Number(gems))), load)}>
          Списать
        </Button>
      </div>

      <div className="grid grid-cols-[1fr_auto_auto] gap-2 items-end">
        <label className="text-xs text-gray-400">
          VIP дней
          <input value={days} onChange={(e) => setDays(e.target.value)} inputMode="numeric" className="mt-1 w-full bg-gray-900 border border-gray-600 px-2 py-1 text-white" />
        </label>
        <Button size="sm" variant="gold" disabled={busy} onClick={() => void run(() => adminGrantVip(playerId, Number(days)), load)}>
          <Crown className="w-3 h-3" /> Выдать VIP
        </Button>
        <Button size="sm" variant="secondary" disabled={busy || !vipActive} onClick={() => void run(() => adminGrantVip(playerId, 0), load)}>
          Снять
        </Button>
      </div>

      <Button
        size="sm"
        variant="purple"
        className="w-full"
        disabled={busy}
        onClick={() => void run(() => adminSetSeasonPass(playerId, !info?.hasPass), load)}
      >
        <Ticket className="w-3 h-3" /> {info?.hasPass ? "Снять VIP-пропуск" : "Активировать VIP-пропуск"}
      </Button>
      <Feedback />
    </div>
  );
}
