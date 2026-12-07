"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useGame } from "@/context/GameContext";
import { getProgression, type IProgressionSnapshot } from "@/actions/progression";
import {
  countClaimables,
  diffNewClaimables,
  getClaimables,
  type IClaimable,
  type TClaimCounts,
} from "@/lib/game/progression";

const SEEN_PREFIX = "ovk-claim-seen:";
const REFRESH_MS = 60_000;
const DEBOUNCE_MS = 1_500;
const TOAST_MS = 7_000;
const MAX_TOASTS = 3;

export interface IClaimToast extends IClaimable {
  shownAt: number;
}

interface ProgressContextValue {
  snapshot: IProgressionSnapshot | null;
  loading: boolean;
  error: string | null;
  claimables: IClaimable[];
  counts: TClaimCounts;
  toasts: IClaimToast[];
  refresh: () => Promise<void>;
  markClaimed: (rewardKey: string, period: string) => void;
  dismissToast: (id: string) => void;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

function readSeen(userId: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_PREFIX + userId);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

function writeSeen(userId: string, seen: Set<string>) {
  try {
    window.localStorage.setItem(SEEN_PREFIX + userId, JSON.stringify(Array.from(seen)));
  } catch {
    return;
  }
}

export function ProgressProvider({ children }: { children: ReactNode }) {
  const { user, profile, userMiners, userGenerators, lastSavedAt } = useGame();
  const userId = user?.id ?? null;
  const [snapshot, setSnapshot] = useState<IProgressionSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<IClaimToast[]>([]);
  const seenRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const inflightRef = useRef<Promise<void> | null>(null);
  const userRef = useRef<string | null>(null);
  const rerunRef = useRef(false);
  const optimisticRef = useRef<{ key: string; period: string }[]>([]);

  useEffect(() => {
    userRef.current = userId;
    initializedRef.current = false;
    seenRef.current = userId ? readSeen(userId) : new Set();
    optimisticRef.current = [];
    setSnapshot(null);
    setToasts([]);
    setError(null);
  }, [userId]);

  const applySnapshot = useCallback((raw: IProgressionSnapshot, owner: string) => {
    const has = (c: { key: string; period: string }) => raw.claims.some((r) => r.key === c.key && r.period === c.period);
    optimisticRef.current = optimisticRef.current.filter((c) => !has(c));
    const data = optimisticRef.current.length > 0 ? { ...raw, claims: [...raw.claims, ...optimisticRef.current] } : raw;
    const list = getClaimables(data);
    const ids = new Set(list.map((c) => c.id));
    if (!initializedRef.current) {
      initializedRef.current = true;
    } else {
      const known = new Set([...Array.from(seenRef.current), ...Array.from(readSeen(owner))]);
      const fresh = diffNewClaimables(list, known);
      if (fresh.length > 0) {
        const now = Date.now();
        setToasts((prev) =>
          [...prev.filter((t) => !fresh.some((f) => f.id === t.id)), ...fresh.map((f) => ({ ...f, shownAt: now }))].slice(-MAX_TOASTS)
        );
      }
    }
    seenRef.current = ids;
    writeSeen(owner, ids);
    setSnapshot(data);
  }, []);

  const refresh = useCallback(async () => {
    const owner = userRef.current;
    if (!owner) return;
    if (inflightRef.current) {
      rerunRef.current = true;
      return inflightRef.current;
    }
    const run = (async () => {
      setLoading(true);
      try {
        const res = await getProgression();
        if (userRef.current !== owner) return;
        if (res.data) {
          applySnapshot(res.data, owner);
          setError(null);
        } else {
          setError(res.error ?? "Не удалось загрузить прогресс");
        }
      } catch {
        if (userRef.current === owner) setError("Ошибка соединения");
      } finally {
        setLoading(false);
        inflightRef.current = null;
        if (rerunRef.current) {
          rerunRef.current = false;
          setTimeout(() => void refreshRef.current(), 0);
        }
      }
    })();
    inflightRef.current = run;
    return run;
  }, [applySnapshot]);

  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  const minerSig = useMemo(
    () => userMiners.map((um) => `${um.id}:${um.upgrade_level ?? 0}:${um.slot_index ?? "-"}`).sort().join("|"),
    [userMiners]
  );
  const generatorSig = useMemo(
    () => userGenerators.map((ug) => `${ug.id}:${ug.upgrade_level ?? 0}`).sort().join("|"),
    [userGenerators]
  );
  const signature = `${minerSig}#${generatorSig}#${profile?.exp ?? 0}#${profile?.player_level ?? 0}#${lastSavedAt ?? 0}`;
  const hasProfile = Boolean(profile);

  useEffect(() => {
    if (!userId || !hasProfile) return;
    const delay = initializedRef.current ? DEBOUNCE_MS : 0;
    const id = setTimeout(() => void refresh(), delay);
    return () => clearTimeout(id);
  }, [userId, hasProfile, signature, refresh]);

  useEffect(() => {
    if (!userId) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const id = setInterval(() => void refresh(), REFRESH_MS);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, refresh]);

  useEffect(() => {
    if (toasts.length === 0) return;
    const oldest = Math.min(...toasts.map((t) => t.shownAt));
    const id = setTimeout(() => {
      const cutoff = Date.now() - TOAST_MS + 50;
      setToasts((prev) => prev.filter((t) => t.shownAt > cutoff));
    }, Math.max(0, oldest + TOAST_MS - Date.now()));
    return () => clearTimeout(id);
  }, [toasts]);

  const markClaimed = useCallback((rewardKey: string, period: string) => {
    if (!optimisticRef.current.some((c) => c.key === rewardKey && c.period === period)) {
      optimisticRef.current = [...optimisticRef.current, { key: rewardKey, period }];
    }
    setSnapshot((prev) =>
      prev && !prev.claims.some((c) => c.key === rewardKey && c.period === period)
        ? { ...prev, claims: [...prev.claims, { key: rewardKey, period }] }
        : prev
    );
    const id = `${rewardKey}@${period}`;
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const claimables = useMemo(() => getClaimables(snapshot), [snapshot]);
  const counts = useMemo(() => countClaimables(claimables), [claimables]);

  const value = useMemo<ProgressContextValue>(
    () => ({ snapshot, loading, error, claimables, counts, toasts, refresh, markClaimed, dismissToast }),
    [snapshot, loading, error, claimables, counts, toasts, refresh, markClaimed, dismissToast]
  );

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error("useProgress must be used within ProgressProvider");
  return ctx;
}
