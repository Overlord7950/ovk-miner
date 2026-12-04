import type { UserMiner, Miner, OfflineEarnings } from "@/types/game";
import { calculateTotalIncome } from "./economy";

const MAX_OFFLINE_MINUTES = 1440;
const OFFLINE_EFFICIENCY = 0.5;

export function getMinutesOffline(lastSyncAt: string): number {
  const lastSync = new Date(lastSyncAt).getTime();
  const now = Date.now();
  const minutes = (now - lastSync) / 60000;
  return Math.min(minutes, MAX_OFFLINE_MINUTES);
}

export function calculateOfflineEarnings(
  lastSyncAt: string,
  userMiners: UserMiner[],
  minersCatalog: Miner[]
): OfflineEarnings {
  const minutesOffline = getMinutesOffline(lastSyncAt);
  const totalOvkPerMinute = calculateTotalIncome(userMiners, minersCatalog);
  const earnings = minutesOffline * totalOvkPerMinute * OFFLINE_EFFICIENCY;

  return {
    balance: 0,
    offline_earnings: earnings,
    minutes_offline: minutesOffline,
  };
}

export function formatOfflineTime(minutes: number): string {
  if (minutes < 1) {
    return "только что";
  }
  if (minutes < 60) {
    const m = Math.floor(minutes);
    return `${m} мин`;
  }
  const hours = Math.floor(minutes / 60);
  const mins = Math.floor(minutes % 60);
  if (hours < 24) {
    return mins > 0 ? `${hours}ч ${mins}мин` : `${hours}ч`;
  }
  return "24+ часов";
}

export function hasSignificantEarnings(earnings: number): boolean {
  return earnings >= 0.001;
}
