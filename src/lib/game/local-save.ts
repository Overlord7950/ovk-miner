/**
 * Локальное сохранение (LocalStorage).
 *
 * Источник истины — сервер (Supabase). Локальный снимок нужен как
 * резервная копия состояния сессии и для данных, которые не стоит
 * хранить в БД (рекорды мини-игр на этом устройстве).
 */

const SNAPSHOT_KEY = "ovk_miner_snapshot_v1";
const BEST_SCORES_KEY = "ovk_miner_arcade_best_v1";

export interface LocalSnapshot {
  userId: string;
  balance: number;
  ovkPerMinute: number;
  savedAt: number;
}

function safeGet<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Хранилище переполнено или недоступно (приватный режим) — не критично
  }
}

export function saveSnapshot(snapshot: LocalSnapshot): void {
  safeSet(SNAPSHOT_KEY, snapshot);
}

export function loadSnapshot(userId: string): LocalSnapshot | null {
  const snap = safeGet<LocalSnapshot>(SNAPSHOT_KEY);
  return snap && snap.userId === userId ? snap : null;
}

export function getBestScore(gameKey: string): number {
  const scores = safeGet<Record<string, number>>(BEST_SCORES_KEY) ?? {};
  return scores[gameKey] ?? 0;
}

/** Сохраняет рекорд, возвращает true, если это новый рекорд */
export function submitBestScore(gameKey: string, score: number): boolean {
  const scores = safeGet<Record<string, number>>(BEST_SCORES_KEY) ?? {};
  if (score <= (scores[gameKey] ?? 0)) return false;
  scores[gameKey] = score;
  safeSet(BEST_SCORES_KEY, scores);
  return true;
}
