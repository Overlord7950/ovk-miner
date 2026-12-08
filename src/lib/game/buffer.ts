export const BUFFER_CAP_MINUTES = 360;
export const BOOST_PERCENT = 50;
export const BOOST_DURATION_MS = 2 * 60_000;
export const BOOST_COOLDOWN_MS = 30 * 60_000;
export const CLAIM_EXP_COOLDOWN_MS = 30_000;

export interface IBufferSnapshot {
  amount: number;
  at: number;
  boostUntil: number | null;
}

export function getBufferCap(ratePerMinute: number): number {
  if (!Number.isFinite(ratePerMinute) || ratePerMinute <= 0) return 0;
  return ratePerMinute * BUFFER_CAP_MINUTES;
}

export function getBoostOverlapMinutes(from: number, now: number, boostUntil: number | null): number {
  if (boostUntil === null || !Number.isFinite(boostUntil)) return 0;
  const start = Math.max(boostUntil - BOOST_DURATION_MS, from);
  const end = Math.min(boostUntil, now);
  return Math.max(0, end - start) / 60_000;
}

export function projectBuffer(snapshot: IBufferSnapshot, ratePerMinute: number, now: number): number {
  const base = Math.max(0, Number.isFinite(snapshot.amount) ? snapshot.amount : 0);
  if (!Number.isFinite(ratePerMinute) || ratePerMinute <= 0) return base;
  const minutes = Math.max(0, now - snapshot.at) / 60_000;
  const overlap = getBoostOverlapMinutes(snapshot.at, now, snapshot.boostUntil);
  const cap = getBufferCap(ratePerMinute);
  return Math.max(base, Math.min(cap, base + ratePerMinute * (minutes + (BOOST_PERCENT / 100) * overlap)));
}

export function getBufferFill(amount: number, cap: number): number {
  if (!Number.isFinite(cap) || cap <= 0) return 0;
  return Math.min(1, Math.max(0, amount / cap));
}

export function isBufferFull(amount: number, cap: number): boolean {
  return cap > 0 && amount >= cap * 0.999;
}

export const BUFFER_CLAIM_SCALE = 100_000_000;

export function getClaimableAmount(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.floor(amount * BUFFER_CLAIM_SCALE) / BUFFER_CLAIM_SCALE;
}

export function isBufferClaimable(amount: number): boolean {
  return getClaimableAmount(amount) > 0;
}

export function getBufferClaimExp(amount: number, avgTier: number): number {
  const claimable = getClaimableAmount(amount);
  if (claimable <= 0) return 0;
  const tier = Number.isFinite(avgTier) && avgTier > 0 ? avgTier : 1;
  return Math.min(500, 5 + Math.floor(Math.log10(claimable + 1) * 5) + Math.round(tier * 3));
}

export function isClaimExpReady(lastClaimAt: string | number | null, now: number): boolean {
  if (lastClaimAt === null) return true;
  const last = typeof lastClaimAt === "number" ? lastClaimAt : Date.parse(lastClaimAt);
  if (!Number.isFinite(last)) return true;
  return now - last > CLAIM_EXP_COOLDOWN_MS;
}

export function getClaimExpPreview(amount: number, avgTier: number, lastClaimAt: string | number | null, now: number): number {
  return isClaimExpReady(lastClaimAt, now) ? getBufferClaimExp(amount, avgTier) : 0;
}

export function getAveragePlacedTier(tiers: number[]): number {
  const valid = tiers.filter((t) => Number.isFinite(t) && t > 0);
  if (valid.length === 0) return 1;
  return valid.reduce((sum, t) => sum + t, 0) / valid.length;
}

export function bufferAlertKey(userId: string): string {
  return `ovk-buffer-full:${userId}`;
}

export function bufferCycleId(lastClaimAt: string | null): string {
  return lastClaimAt ?? "initial";
}
