"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { getClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { Profile, Miner, UserMiner, GameState, OfficeStats } from "@/types/game";
import { getOfficeStats, getOvkPerSecond } from "@/lib/game/economy";
import type { User } from "@supabase/supabase-js";

interface GameContextValue extends GameState {
  user: User | null;
  stats: OfficeStats | null;
  refreshProfile: () => Promise<void>;
  refreshMiners: () => Promise<void>;
  updateBalance: (newBalance: number) => void;
  updateProfile: (updates: Partial<Profile>) => void;
  addUserMiner: (userMiner: UserMiner) => void;
  updateUserMiner: (id: string, updates: Partial<UserMiner>) => void;
  removeUserMiner: (id: string) => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [miners, setMiners] = useState<Miner[]>([]);
  const [userMiners, setUserMiners] = useState<UserMiner[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const balanceRef = useRef<number>(0);
  const lastUpdateRef = useRef<number>(Date.now());

  const supabase = getClient();

  const fetchMiners = useCallback(async (): Promise<boolean> => {
    try {
      const { data, error: fetchError } = await supabase
        .from("miners")
        .select("*")
        .order("id");

      if (fetchError) {
        console.error("Error fetching miners:", fetchError);
        setError(`Ошибка загрузки каталога майнеров: ${fetchError.message}`);
        return false;
      }

      if (!data || data.length === 0) {
        console.warn("No miners found in database");
        setError("Каталог майнеров пуст. Выполните SQL-схему в Supabase.");
        return false;
      }

      setMiners(data as Miner[]);
      return true;
    } catch (err) {
      console.error("Exception fetching miners:", err);
      setError("Ошибка соединения с базой данных");
      return false;
    }
  }, [supabase]);

  const fetchProfile = useCallback(async (userId: string): Promise<boolean> => {
    try {
      try {
        const { data: syncData, error: syncError } = await supabase.rpc("sync_player_state", {
          p_user_id: userId,
        });

        if (!syncError) {
          const syncResult = syncData as Array<{ offline_earnings: number }> | null;
          if (syncResult && syncResult[0]?.offline_earnings > 0.001) {
            console.log(`Offline earnings: +${syncResult[0].offline_earnings.toFixed(4)} OVK`);
          }
        }
      } catch {
        // Sync RPC may not exist
      }

      const { data, error: fetchError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .single();

      if (fetchError) {
        console.error("Error fetching profile:", fetchError);
        if (fetchError.code === "PGRST116") {
          setError("Профиль не найден. Возможно, триггер создания профиля не сработал.");
        } else {
          setError(`Ошибка загрузки профиля: ${fetchError.message}`);
        }
        return false;
      }

      if (!data) {
        setError("Профиль не найден");
        return false;
      }

      const profileData = data as Profile;
      setProfile(profileData);
      balanceRef.current = profileData.balance_ovk;
      lastUpdateRef.current = Date.now();
      return true;
    } catch (err) {
      console.error("Exception fetching profile:", err);
      setError("Ошибка загрузки профиля");
      return false;
    }
  }, [supabase]);

  const fetchUserMiners = useCallback(async (userId: string): Promise<boolean> => {
    try {
      const { data, error: fetchError } = await supabase
        .from("user_miners")
        .select("*, miner:miners(*)")
        .eq("user_id", userId);

      if (fetchError) {
        console.error("Error fetching user miners:", fetchError);
        setError(`Ошибка загрузки ваших майнеров: ${fetchError.message}`);
        return false;
      }

      setUserMiners((data || []) as UserMiner[]);
      return true;
    } catch (err) {
      console.error("Exception fetching user miners:", err);
      setError("Ошибка загрузки ваших майнеров");
      return false;
    }
  }, [supabase]);

  useEffect(() => {
    const initGame = async () => {
      setIsLoading(true);
      setError(null);

      if (!isSupabaseConfigured()) {
        setError(
          "Supabase не настроен. Проверьте .env.local:\n" +
          "• NEXT_PUBLIC_SUPABASE_URL должен быть https://your-project.supabase.co\n" +
          "• NEXT_PUBLIC_SUPABASE_ANON_KEY должен начинаться с 'eyJ...'"
        );
        setIsLoading(false);
        return;
      }

      try {
        const {
          data: { user: authUser },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) {
          console.error("Auth error:", authError);
        }

        setUser(authUser);

        const minersOk = await fetchMiners();

        if (!minersOk) {
          setIsLoading(false);
          return;
        }

        if (authUser) {
          const [profileOk, userMinersOk] = await Promise.all([
            fetchProfile(authUser.id),
            fetchUserMiners(authUser.id),
          ]);

          if (!profileOk || !userMinersOk) {
            setIsLoading(false);
            return;
          }
        }
      } catch (err) {
        console.error("Error initializing game:", err);
        setError("Ошибка загрузки игры. Проверьте подключение к интернету.");
      } finally {
        setIsLoading(false);
      }
    };

    initGame();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log("Auth state changed:", event);
      setUser(session?.user ?? null);

      if (session?.user) {
        setIsLoading(true);
        setError(null);
        try {
          const needsMiners = miners.length === 0;
          if (needsMiners) {
            await fetchMiners();
          }
          await Promise.all([
            fetchProfile(session.user.id),
            fetchUserMiners(session.user.id),
          ]);
        } finally {
          setIsLoading(false);
        }
      } else {
        setProfile(null);
        setUserMiners([]);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, fetchMiners, fetchProfile, fetchUserMiners]);

  useEffect(() => {
    if (!profile || userMiners.length === 0) return;

    const stats = getOfficeStats(userMiners, miners, profile.office_slots);
    if (stats.totalOvkPerMinute === 0) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const secondsElapsed = (now - lastUpdateRef.current) / 1000;
      const ovkPerSecond = getOvkPerSecond(stats.totalOvkPerMinute);
      const earned = ovkPerSecond * secondsElapsed;

      balanceRef.current += earned;
      lastUpdateRef.current = now;

      setProfile((prev) =>
        prev ? { ...prev, balance_ovk: balanceRef.current } : null
      );
    }, 1000);

    return () => clearInterval(interval);
  }, [profile?.id, userMiners, miners, profile?.office_slots]);

  useEffect(() => {
    if (!user || !profile) return;

    const syncToServer = async () => {
      try {
        await supabase
          .from("profiles")
          .update({
            balance_ovk: balanceRef.current,
            last_sync_at: new Date().toISOString(),
          })
          .eq("id", user.id);
      } catch (err) {
        console.error("Sync error:", err);
      }
    };

    const syncInterval = setInterval(syncToServer, 60000);

    const handleUnload = () => {
      const data = JSON.stringify({
        balance_ovk: balanceRef.current,
        last_sync_at: new Date().toISOString(),
      });
      navigator.sendBeacon?.(`/api/sync?userId=${user.id}`, data);
    };

    window.addEventListener("beforeunload", handleUnload);

    return () => {
      clearInterval(syncInterval);
      window.removeEventListener("beforeunload", handleUnload);
      syncToServer();
    };
  }, [user?.id, profile?.id, supabase]);

  const refreshProfile = useCallback(async () => {
    if (user) {
      await fetchProfile(user.id);
    }
  }, [user, fetchProfile]);

  const refreshMiners = useCallback(async () => {
    if (user) {
      await fetchUserMiners(user.id);
    }
  }, [user, fetchUserMiners]);

  const updateBalance = useCallback((newBalance: number) => {
    balanceRef.current = newBalance;
    lastUpdateRef.current = Date.now();
    setProfile((prev) => (prev ? { ...prev, balance_ovk: newBalance } : null));
  }, []);

  const updateProfile = useCallback((updates: Partial<Profile>) => {
    setProfile((prev) => (prev ? { ...prev, ...updates } : null));
    if (updates.balance_ovk !== undefined) {
      balanceRef.current = updates.balance_ovk;
      lastUpdateRef.current = Date.now();
    }
  }, []);

  const addUserMiner = useCallback((userMiner: UserMiner) => {
    setUserMiners((prev) => [...prev, userMiner]);
  }, []);

  const updateUserMiner = useCallback(
    (id: string, updates: Partial<UserMiner>) => {
      setUserMiners((prev) =>
        prev.map((um) => (um.id === id ? { ...um, ...updates } : um))
      );
    },
    []
  );

  const removeUserMiner = useCallback((id: string) => {
    setUserMiners((prev) => prev.filter((um) => um.id !== id));
  }, []);

  const stats = profile
    ? getOfficeStats(userMiners, miners, profile.office_slots)
    : null;

  const value: GameContextValue = {
    user,
    profile,
    miners,
    userMiners,
    isLoading,
    error,
    stats,
    refreshProfile,
    refreshMiners,
    updateBalance,
    updateProfile,
    addUserMiner,
    updateUserMiner,
    removeUserMiner,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error("useGame must be used within a GameProvider");
  }
  return context;
}
