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

export const MINER_BUFFER_MINUTES = 500;
export const MINER_RELEASE_BASE_EXP = 50;

export interface IMinerBufferSnapshot {
  userMinerId: string;
  powered: boolean;
  rate: number;
  cap: number;
  amount: number;
  expFull: number;
  lastReleaseAt: string | null;
}

export interface IMinerBufferProjection {
  amount: number;
  cap: number;
  rate: number;
  fill: number;
  isFull: boolean;
  claimable: boolean;
  expFull: number;
  expGain: number;
  powered: boolean;
  lastReleaseAt: string | null;
}

export function getMinerBufferCap(income: number): number {
  if (!Number.isFinite(income) || income <= 0) return 0;
  return income * MINER_BUFFER_MINUTES;
}

export function getMinerReleaseExp(tier: number, upgradeLevel: number): number {
  const t = Number.isFinite(tier) ? Math.max(1, Math.floor(tier)) : 1;
  const l = Number.isFinite(upgradeLevel) ? Math.min(3, Math.max(0, Math.floor(upgradeLevel))) : 0;
  return Math.round(MINER_RELEASE_BASE_EXP * (1 + (t - 1) * 0.5) * (1 + 0.25 * l));
}

export function getMinerReleaseGain(expFull: number, amount: number, cap: number, expFactor = 1): number {
  const claimable = getClaimableAmount(amount);
  if (!Number.isFinite(cap) || cap <= 0 || claimable <= 0 || !Number.isFinite(expFull) || expFull <= 0) return 0;
  const factor = Number.isFinite(expFactor) && expFactor > 0 ? expFactor : 1;
  return Math.floor(expFull * factor * Math.min(1, claimable / cap));
}

export const OFFICE_SYNC_TIMEOUT_MS = 12_000;

export function withTimeout<T>(promise: Promise<T>, ms: number, message = "Сервер не ответил вовремя"): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = setTimeout(() => reject(new Error(message)), Math.max(1, ms));
    promise.then(
      (value) => {
        clearTimeout(id);
        resolve(value);
      },
      (err) => {
        clearTimeout(id);
        reject(err);
      }
    );
  });
}

export function projectMinerBuffer(snapshot: IMinerBufferSnapshot, at: number, now: number, boostUntil: number | null): IMinerBufferProjection {
  const base = Math.max(0, Number.isFinite(snapshot.amount) ? snapshot.amount : 0);
  const cap = Math.max(0, Number.isFinite(snapshot.cap) ? snapshot.cap : 0);
  const rate = Math.max(0, Number.isFinite(snapshot.rate) ? snapshot.rate : 0);
  const minutes = Math.max(0, now - at) / 60_000;
  const overlap = getBoostOverlapMinutes(at, now, boostUntil);
  const amount = rate > 0 ? Math.max(base, Math.min(cap, base + rate * (minutes + (BOOST_PERCENT / 100) * overlap))) : base;
  const fill = cap > 0 ? Math.min(1, amount / cap) : amount > 0 ? 1 : 0;
  return {
    amount,
    cap,
    rate,
    fill,
    isFull: cap > 0 && amount >= cap * 0.999,
    claimable: isBufferClaimable(amount),
    expFull: snapshot.expFull,
    expGain: getMinerReleaseGain(snapshot.expFull, amount, cap),
    powered: snapshot.powered,
    lastReleaseAt: snapshot.lastReleaseAt,
  };
}

export function minerAlertKey(userId: string): string {
  return `ovk-miner-full:${userId}`;
}

export function minerCycleId(userMinerId: string, lastReleaseAt: string | null): string {
  return `${userMinerId}@${lastReleaseAt ?? "initial"}`;
}
