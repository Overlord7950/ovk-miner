import { ACHIEVEMENTS, MISSIONS, type IAchievementDef, type IMissionDef, type TMissionCycle } from "./progression-data";

export * from "./progression-data";

export const MAX_PLAYER_LEVEL = 200;

export const EXP_REWARDS = {
  buyMinerBase: 10,
  buyMinerPerTier: 5,
  buyGenerator: 15,
  upgradePerLevel: 20,
  merge: 40,
  claimBase: 5,
} as const;

export function expToNextLevel(level: number): number {
  const k = Math.max(0, Math.floor(level) - 1);
  return 50 + 20 * k + 2 * k * k;
}

export function totalExpForLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < Math.min(Math.floor(level), MAX_PLAYER_LEVEL); l++) total += expToNextLevel(l);
  return total;
}

export function levelForExp(exp: number): number {
  let level = 1;
  let remaining = Math.max(0, Math.floor(Number(exp) || 0));
  while (level < MAX_PLAYER_LEVEL && remaining >= expToNextLevel(level)) {
    remaining -= expToNextLevel(level);
    level += 1;
  }
  return level;
}

export interface ILevelInfo {
  level: number;
  exp: number;
  intoLevel: number;
  needed: number;
  progress: number;
  isMax: boolean;
  nextReward: number;
}

export function levelUpReward(level: number): number {
  return Math.round(level * level * 0.2 * 100) / 100;
}

export function getLevelInfo(exp: number): ILevelInfo {
  const safeExp = Math.max(0, Math.floor(Number(exp) || 0));
  const level = levelForExp(safeExp);
  const isMax = level >= MAX_PLAYER_LEVEL;
  const intoLevel = safeExp - totalExpForLevel(level);
  const needed = isMax ? 0 : expToNextLevel(level);
  return {
    level,
    exp: safeExp,
    intoLevel,
    needed,
    progress: isMax ? 1 : Math.min(1, intoLevel / needed),
    isMax,
    nextReward: isMax ? 0 : levelUpReward(level + 1),
  };
}

export function getClaimExp(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return EXP_REWARDS.claimBase + Math.floor(Math.log10(amount + 1) * 5);
}

export function getNextReset(cycle: TMissionCycle, now: Date = new Date()): Date {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  if (cycle === "daily") return new Date(Date.UTC(y, m, d + 1));
  if (cycle === "weekly") {
    const dow = (now.getUTCDay() + 6) % 7;
    return new Date(Date.UTC(y, m, d + 7 - dow));
  }
  return new Date(Date.UTC(y, m + 1, 1));
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (days > 0) return `${days}д ${pad(hours)}:${pad(minutes)}`;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export const CYCLE_LABELS: Record<TMissionCycle, string> = {
  daily: "Ежедневные",
  weekly: "Еженедельные",
  monthly: "Ежемесячные",
};

export function getMissionsByCycle(cycle: TMissionCycle): IMissionDef[] {
  return MISSIONS.filter((m) => m.cycle === cycle);
}

export function findAchievement(key: string): IAchievementDef | undefined {
  return ACHIEVEMENTS.find((a) => a.key === key);
}

export type TClaimTab = TMissionCycle | "achievements";

export interface IProgressState {
  periods: { daily: string; weekly: string; monthly: string; all: string };
  counters: { period: string; counter: string; value: number }[];
  claims: { key: string; period: string }[];
  metrics: Record<string, number>;
}

export interface IClaimable {
  id: string;
  tab: TClaimTab;
  title: string;
  rewardKey: string;
  period: string;
  missionKey?: string;
  achievementKey?: string;
  tier?: number;
}

export type TClaimCounts = Record<TClaimTab, number> & { total: number };

export function claimId(rewardKey: string, period: string): string {
  return `${rewardKey}@${period}`;
}

export function getClaimedSet(state: Pick<IProgressState, "claims"> | null | undefined): Set<string> {
  return new Set((state?.claims ?? []).map((c) => claimId(c.key, c.period)));
}

export function getCounterValue(state: IProgressState | null | undefined, period: string, counter: string): number {
  return state?.counters.find((c) => c.period === period && c.counter === counter)?.value ?? 0;
}

export function getNextAchievementTier(achievement: IAchievementDef, claimed: Set<string>): number {
  return achievement.tiers.findIndex((_, i) => !claimed.has(claimId(`ach:${achievement.key}:${i + 1}`, "all")));
}

export function getClaimables(state: IProgressState | null | undefined): IClaimable[] {
  if (!state) return [];
  const claimed = getClaimedSet(state);
  const result: IClaimable[] = [];
  for (const m of MISSIONS) {
    const period = state.periods[m.cycle];
    if (!period) continue;
    const rewardKey = `mission:${m.key}`;
    const id = claimId(rewardKey, period);
    if (claimed.has(id)) continue;
    if (getCounterValue(state, period, m.counter) < m.target) continue;
    result.push({ id, tab: m.cycle, title: m.title, rewardKey, period, missionKey: m.key });
  }
  for (const a of ACHIEVEMENTS) {
    const index = getNextAchievementTier(a, claimed);
    if (index < 0) continue;
    const tier = a.tiers[index];
    if (Number(state.metrics[a.metric] ?? 0) < tier.target) continue;
    const rewardKey = `ach:${a.key}:${index + 1}`;
    result.push({
      id: claimId(rewardKey, "all"),
      tab: "achievements",
      title: `${a.title} · ступень ${index + 1}`,
      rewardKey,
      period: "all",
      achievementKey: a.key,
      tier: index + 1,
    });
  }
  return result;
}

export function countClaimables(list: IClaimable[]): TClaimCounts {
  const counts: TClaimCounts = { daily: 0, weekly: 0, monthly: 0, achievements: 0, total: 0 };
  for (const c of list) {
    counts[c.tab] += 1;
    counts.total += 1;
  }
  return counts;
}

export function diffNewClaimables(list: IClaimable[], seen: Set<string>): IClaimable[] {
  return list.filter((c) => !seen.has(c.id));
}
