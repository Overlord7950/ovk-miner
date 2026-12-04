import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatOVK(amount: number): string {
  if (amount < 0.01) {
    return amount.toFixed(6);
  }
  if (amount < 1) {
    return amount.toFixed(4);
  }
  if (amount < 1000) {
    return amount.toFixed(2);
  }
  if (amount < 1_000_000) {
    return (amount / 1000).toFixed(2) + "K";
  }
  if (amount < 1_000_000_000) {
    return (amount / 1_000_000).toFixed(2) + "M";
  }
  return (amount / 1_000_000_000).toFixed(2) + "B";
}

export function formatOVKRate(rate: number): string {
  if (rate < 0.0001) {
    return rate.toFixed(8);
  }
  if (rate < 0.01) {
    return rate.toFixed(6);
  }
  if (rate < 1) {
    return rate.toFixed(4);
  }
  return formatOVK(rate);
}

export function formatPower(watts: number): string {
  if (watts < 1000) {
    return `${watts}W`;
  }
  return `${(watts / 1000).toFixed(1)}kW`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 1) {
    return "менее минуты";
  }
  if (minutes < 60) {
    return `${Math.floor(minutes)} мин`;
  }
  const hours = Math.floor(minutes / 60);
  const mins = Math.floor(minutes % 60);
  if (hours < 24) {
    return mins > 0 ? `${hours}ч ${mins}мин` : `${hours}ч`;
  }
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;
  return remainingHours > 0 ? `${days}д ${remainingHours}ч` : `${days}д`;
}

export function calculateROI(price: number, ovkPerMinute: number): number {
  if (ovkPerMinute <= 0) return Infinity;
  return price / ovkPerMinute;
}

export function getTierColor(tier: number): string {
  const colors: Record<number, string> = {
    1: "text-gray-400",
    2: "text-green-400",
    3: "text-blue-400",
    4: "text-purple-400",
    5: "text-yellow-400",
    6: "text-orange-400",
    7: "text-red-400",
    8: "text-pink-400",
    9: "text-cyan-400",
    10: "text-gradient-ovk",
  };
  return colors[tier] || "text-gray-400";
}

export function getTierBgColor(tier: number): string {
  const colors: Record<number, string> = {
    1: "bg-gray-500/20",
    2: "bg-green-500/20",
    3: "bg-blue-500/20",
    4: "bg-purple-500/20",
    5: "bg-yellow-500/20",
    6: "bg-orange-500/20",
    7: "bg-red-500/20",
    8: "bg-pink-500/20",
    9: "bg-cyan-500/20",
    10: "bg-gradient-to-r from-ovk-500/20 to-ovk-700/20",
  };
  return colors[tier] || "bg-gray-500/20";
}
