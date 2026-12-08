"use client";

import { useGame } from "@/context/GameContext";
import { MAX_PRESTIGE, getHeatState } from "@/lib/game/systems";

export interface IDatacenterAlerts {
  fullBuffers: number;
  overheated: boolean;
  prestigeReady: boolean;
  count: number;
  title: string;
}

export function useDatacenterAlerts(): IDatacenterAlerts {
  const { profile, buffer, systems } = useGame();
  const fullBuffers = buffer.ready ? buffer.fullMiners : 0;
  const heat = systems.ready ? getHeatState(systems.temp) : "cool";
  const overheated = heat === "hot" || heat === "critical";
  const level = profile?.player_level ?? 1;
  const prestigeReady = systems.ready && systems.prestigeLevel < MAX_PRESTIGE && level >= systems.prestigeRequired;
  const parts: string[] = [];
  if (fullBuffers > 0) parts.push(`Полных буферов: ${fullBuffers}`);
  if (overheated) parts.push(`Перегрев ${systems.temp.toFixed(0)}°C`);
  if (prestigeReady) parts.push("Доступна миграция дата-центра");
  return {
    fullBuffers,
    overheated,
    prestigeReady,
    count: (fullBuffers > 0 ? 1 : 0) + (overheated ? 1 : 0) + (prestigeReady ? 1 : 0),
    title: parts.length > 0 ? parts.join(" · ") : "Управление дата-центром",
  };
}
