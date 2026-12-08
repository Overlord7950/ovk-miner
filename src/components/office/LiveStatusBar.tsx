"use client";

import Link from "next/link";
import { Coins, Rocket, Thermometer, Zap } from "lucide-react";
import { useGame } from "@/context/GameContext";
import { cn, formatPower } from "@/lib/utils";
import { getHeatState } from "@/lib/game/systems";

export function LiveStatusBar({ className }: { className?: string }) {
  const { stats, buffer, systems } = useGame();
  if (!stats) return null;
  const load = stats.availablePowerWatts > 0 ? stats.totalPowerWatts / stats.availablePowerWatts : stats.totalPowerWatts > 0 ? 2 : 0;
  const heat = getHeatState(systems.temp);
  const items = [
    {
      key: "net",
      icon: Zap,
      tone: load > 1 ? "bad" : load > 0.85 ? "warn" : "ok",
      text: `Сеть ${Math.round(Math.min(load, 9.99) * 100)}% · ${formatPower(stats.totalPowerWatts)}/${formatPower(stats.availablePowerWatts)}`,
    },
    {
      key: "heat",
      icon: Thermometer,
      tone: heat === "hot" || heat === "critical" ? "bad" : heat === "warm" ? "warn" : "ok",
      text: `${systems.temp.toFixed(0)}°C${systems.heatMult < 1 ? ` · −${Math.round((1 - systems.heatMult) * 100)}%` : ""}`,
    },
    {
      key: "buf",
      icon: Coins,
      tone: buffer.fullMiners > 0 ? "warn" : "ok",
      text: `Буферы ${Math.round(buffer.fill * 100)}%${buffer.fullMiners > 0 ? ` · полных ${buffer.fullMiners}` : ""}`,
    },
    {
      key: "boost",
      icon: Rocket,
      tone: buffer.boostActive ? "boost" : "ok",
      text: buffer.boostActive ? "Буст активен" : "Буст не активен",
    },
  ] as const;

  return (
    <Link href="/office" className={cn("live-bar", className)} title="Перейти в офис">
      {items.map(({ key, icon: Icon, tone, text }) => (
        <span key={key} className={cn("live-pill", `live-${tone}`)}>
          <Icon className="w-3 h-3" />
          {text}
        </span>
      ))}
    </Link>
  );
}
