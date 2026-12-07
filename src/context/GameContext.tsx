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
import type {
  Profile,
  Miner,
  UserMiner,
  Generator,
  UserGenerator,
  GameState,
  OfficeStats,
  ActiveBoost,
  DecorItem,
  UserDecor,
  OfflineReport,
  RackItem,
  SellMinerResult,
} from "@/types/game";
import { sellMiner } from "@/actions/miners";
import { getOfficeStats, getOvkPerSecond } from "@/lib/game/economy";
import { DEFAULT_DECOR_CATALOG, getDecorBonusPercent } from "@/lib/game/decor";
import { getMinerCapacity } from "@/lib/game/placement";
import { saveSnapshot } from "@/lib/game/local-save";
import { hasSignificantEarnings } from "@/lib/game/offline";
import type { User } from "@supabase/supabase-js";

/** Интервал автосохранения прогресса на сервер и в LocalStorage */
const AUTOSAVE_INTERVAL_MS = 30_000;

interface GameContextValue extends GameState {
  user: User | null;
  stats: OfficeStats | null;
  boosts: ActiveBoost[];
  decorCatalog: DecorItem[];
  rackCatalog: RackItem[];
  userDecor: UserDecor[];
  offlineReport: OfflineReport | null;
  lastSavedAt: number | null;
  savedBalance: number;
  claimEarnings: () => Promise<boolean>;
  sellUserMiner: (userMinerId: string) => Promise<SellMinerResult>;
  dismissOfflineReport: () => void;
  refreshBoosts: () => Promise<void>;
  refreshDecor: () => Promise<void>;
  refreshCatalogs: () => Promise<void>;
  setUserDecor: React.Dispatch<React.SetStateAction<UserDecor[]>>;
  refreshProfile: () => Promise<void>;
  refreshMiners: () => Promise<void>;
  refreshGenerators: () => Promise<void>;
  updateBalance: (newBalance: number) => void;
  updateProfile: (updates: Partial<Profile>) => void;
  addUserMiner: (userMiner: UserMiner) => void;
  updateUserMiner: (id: string, updates: Partial<UserMiner>) => void;
  removeUserMiner: (id: string) => void;
  addUserGenerator: (userGenerator: UserGenerator) => void;
  updateUserGenerator: (id: string, updates: Partial<UserGenerator>) => void;
  removeUserGenerator: (id: string) => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [miners, setMiners] = useState<Miner[]>([]);
  const [userMiners, setUserMiners] = useState<UserMiner[]>([]);
  const [generators, setGenerators] = useState<Generator[]>([]);
  const [userGenerators, setUserGenerators] = useState<UserGenerator[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [boosts, setBoosts] = useState<ActiveBoost[]>([]);
  const [decorCatalog, setDecorCatalog] = useState<DecorItem[]>([]);
  const [userDecor, setUserDecor] = useState<UserDecor[]>([]);
  const [rackCatalog, setRackCatalog] = useState<RackItem[]>([]);
  const [offlineReport, setOfflineReport] = useState<OfflineReport | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [savedBalance, setSavedBalance] = useState(0);
  const userIdRef = useRef<string | null>(null);
  const savingRef = useRef(false);

  const balanceRef = useRef<number>(0);
  const lastUpdateRef = useRef<number>(Date.now());
  const boostsRef = useRef<ActiveBoost[]>([]);
  const ratePerMinuteRef = useRef<number>(0);

  const supabase = getClient();

  useEffect(() => {
    userIdRef.current = user?.id ?? null;
  }, [user?.id]);

  const persistBalance = useCallback(async (): Promise<boolean> => {
    const userId = userIdRef.current;
    if (!userId || savingRef.current) return false;
    savingRef.current = true;
    const snapshot = balanceRef.current;
    try {
      const { error: syncError } = await supabase
        .from("profiles")
        .update({
          balance_ovk: snapshot,
          last_sync_at: new Date().toISOString(),
        })
        .eq("id", userId);
      if (syncError) return false;
      setLastSavedAt(Date.now());
      setSavedBalance(snapshot);
      return true;
    } catch (err) {
      console.error("Sync error:", err);
      return false;
    } finally {
      savingRef.current = false;
    }
  }, [supabase]);

  // Бусты аркады. Если миграция ещё не выполнена — тихо работаем без них.
  const fetchBoosts = useCallback(async (_userId: string): Promise<void> => {
    setBoosts([]);
  }, []);

  const fetchDecor = useCallback(async (userId: string): Promise<void> => {
    try {
      const [catalogRes, ownedRes] = await Promise.all([
        supabase.from("decor_items").select("*").order("sort_order"),
        supabase.from("user_decor").select("*").eq("user_id", userId),
      ]);
      const remote = catalogRes.error ? [] : ((catalogRes.data || []) as DecorItem[]);
      setDecorCatalog(
        remote.length > 0
          ? remote.map((d) => ({
              ...d,
              price_ovk: Number(d.price_ovk),
              bonus_percent: Number(d.bonus_percent),
            }))
          : DEFAULT_DECOR_CATALOG
      );
      if (!ownedRes.error) {
        setUserDecor((ownedRes.data || []) as UserDecor[]);
      }
    } catch {
      setDecorCatalog(DEFAULT_DECOR_CATALOG);
    }
  }, [supabase]);

  const fetchRackCatalog = useCallback(async (): Promise<void> => {
    try {
      const { data, error: fetchError } = await supabase
        .from("rack_items")
        .select("*")
        .order("sort_order")
        .order("id");
      if (fetchError) return;
      setRackCatalog(
        ((data || []) as RackItem[]).map((r) => ({
          ...r,
          capacity: Number(r.capacity),
          price_ovk: Number(r.price_ovk),
        }))
      );
    } catch {
      setRackCatalog([]);
    }
  }, [supabase]);

  const refreshCatalogs = useCallback(async (): Promise<void> => {
    try {
      const [minersRes, generatorsRes, decorRes] = await Promise.all([
        supabase.from("miners").select("*").order("id"),
        supabase.from("generators").select("*").order("id"),
        supabase.from("decor_items").select("*").order("sort_order"),
        fetchRackCatalog(),
      ]);
      if (!minersRes.error && minersRes.data && minersRes.data.length > 0) {
        setMiners(minersRes.data as Miner[]);
      }
      if (!generatorsRes.error && generatorsRes.data) {
        setGenerators(generatorsRes.data as Generator[]);
      }
      if (!decorRes.error && decorRes.data && decorRes.data.length > 0) {
        setDecorCatalog(
          (decorRes.data as DecorItem[]).map((d) => ({
            ...d,
            price_ovk: Number(d.price_ovk),
            bonus_percent: Number(d.bonus_percent),
          }))
        );
      }
    } catch {
      return;
    }
  }, [supabase, fetchRackCatalog]);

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

  const fetchGenerators = useCallback(async (): Promise<boolean> => {
    try {
      const { data, error: fetchError } = await supabase
        .from("generators")
        .select("*")
        .order("id");

      if (fetchError) {
        console.error("Error fetching generators:", fetchError);
        return false;
      }

      setGenerators((data || []) as Generator[]);
      return true;
    } catch (err) {
      console.error("Exception fetching generators:", err);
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
          const syncResult = syncData as Array<{
            offline_earnings: number;
            minutes_offline: number;
          }> | null;
          const earnings = Number(syncResult?.[0]?.offline_earnings ?? 0);
          // Отчёт показываем только за заметное отсутствие (> 1 мин)
          const minutes = Number(syncResult?.[0]?.minutes_offline ?? 0);
          if (hasSignificantEarnings(earnings) && minutes >= 1) {
            setOfflineReport({ earnings, minutes });
          }
        }
      } catch {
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

      if (profileData.is_banned) {
        setError("Ваш аккаунт заблокирован. Обратитесь к администратору.");
        return false;
      }

      setProfile(profileData);
      balanceRef.current = profileData.balance_ovk;
      setSavedBalance(profileData.balance_ovk);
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

  const fetchUserGenerators = useCallback(async (userId: string): Promise<boolean> => {
    try {
      const { data, error: fetchError } = await supabase
        .from("user_generators")
        .select("*, generator:generators(*)")
        .eq("user_id", userId);

      if (fetchError) {
        console.error("Error fetching user generators:", fetchError);
        return false;
      }

      setUserGenerators((data || []) as UserGenerator[]);
      return true;
    } catch (err) {
      console.error("Exception fetching user generators:", err);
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

        const [minersOk] = await Promise.all([
          fetchMiners(),
          fetchGenerators(),
          fetchRackCatalog(),
        ]);

        if (!minersOk) {
          setIsLoading(false);
          return;
        }

        if (authUser) {
          const [profileOk, userMinersOk, userGeneratorsOk] = await Promise.all([
            fetchProfile(authUser.id),
            fetchUserMiners(authUser.id),
            fetchUserGenerators(authUser.id),
          ]);

          if (!profileOk || !userMinersOk) {
            setIsLoading(false);
            return;
          }

          await Promise.all([fetchBoosts(authUser.id), fetchDecor(authUser.id)]);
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
          const needsGenerators = generators.length === 0;
          if (needsMiners || needsGenerators) {
            await Promise.all([
              needsMiners ? fetchMiners() : Promise.resolve(),
              needsGenerators ? fetchGenerators() : Promise.resolve(),
            ]);
          }
          await Promise.all([
            fetchProfile(session.user.id),
            fetchUserMiners(session.user.id),
            fetchUserGenerators(session.user.id),
            fetchBoosts(session.user.id),
            fetchDecor(session.user.id),
          ]);
        } finally {
          setIsLoading(false);
        }
      } else {
        setProfile(null);
        setUserMiners([]);
        setUserGenerators([]);
        setBoosts([]);
        setUserDecor([]);
        setOfflineReport(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
    // miners.length и generators.length проверяются в callback для условной загрузки,
    // добавление в deps вызовет лишние пересоздания subscription
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, fetchMiners, fetchGenerators, fetchRackCatalog, fetchProfile, fetchUserMiners, fetchUserGenerators, fetchBoosts, fetchDecor]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshCatalogs();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    const id = setInterval(() => void refreshCatalogs(), 120_000);
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(id);
    };
  }, [refreshCatalogs]);

  useEffect(() => {
    boostsRef.current = boosts;
  }, [boosts]);

  const decorPercent = getDecorBonusPercent(userDecor, decorCatalog);

  // Пересчёт баланса в реальном времени (тик раз в секунду).
  // Буст пересчитывается на каждом тике, чтобы истёкший буст
  // перестал действовать ровно в момент окончания.
  useEffect(() => {
    if (!profile || userMiners.length === 0) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const stats = getOfficeStats(
        userMiners,
        miners,
        getMinerCapacity(profile),
        userGenerators,
        generators,
        profile.unlocked_gen_slots,
        {
          boostPercent: 0,
          decorPercent,
        }
      );
      ratePerMinuteRef.current = stats.effectiveOvkPerMinute;

      const secondsElapsed = (now - lastUpdateRef.current) / 1000;
      lastUpdateRef.current = now;
      if (stats.effectiveOvkPerMinute <= 0) return;

      balanceRef.current += getOvkPerSecond(stats.effectiveOvkPerMinute) * secondsElapsed;

      setProfile((prev) =>
        prev ? { ...prev, balance_ovk: balanceRef.current } : null
      );
    }, 1000);

    return () => clearInterval(interval);
    // Зависимости ограничены для избежания пересоздания интервала при каждом обновлении профиля
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, userMiners, miners, userGenerators, generators, profile?.office_slots, profile?.rack_count, profile?.rack_layout, profile?.unlocked_gen_slots, decorPercent]);

  // Автосохранение: сервер + LocalStorage каждые 30 секунд,
  // а также при скрытии вкладки и закрытии страницы
  useEffect(() => {
    if (!user || !profile) return;

    const writeLocal = () => {
      saveSnapshot({
        userId: user.id,
        balance: balanceRef.current,
        ovkPerMinute: ratePerMinuteRef.current,
        savedAt: Date.now(),
      });
    };

    const syncToServer = async () => {
      writeLocal();
      await persistBalance();
    };

    const syncInterval = setInterval(syncToServer, AUTOSAVE_INTERVAL_MS);

    const sendBeacon = () => {
      writeLocal();
      const data = JSON.stringify({
        balance_ovk: balanceRef.current,
        last_sync_at: new Date().toISOString(),
      });
      navigator.sendBeacon?.(`/api/sync?userId=${user.id}`, data);
    };

    // На мобильных beforeunload часто не срабатывает — страхуемся visibilitychange
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") sendBeacon();
    };

    window.addEventListener("beforeunload", sendBeacon);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(syncInterval);
      window.removeEventListener("beforeunload", sendBeacon);
      document.removeEventListener("visibilitychange", handleVisibility);
      syncToServer();
    };
    // profile и user используются внутри для синхронизации, но мы хотим чтобы интервал
    // создавался только при изменении id пользователя/профиля, а не при каждом обновлении баланса
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, profile?.id, persistBalance]);

  const claimEarnings = useCallback(async (): Promise<boolean> => {
    if (balanceRef.current - savedBalance <= 0) return false;
    return persistBalance();
  }, [persistBalance, savedBalance]);

  const sellUserMiner = useCallback(
    async (userMinerId: string): Promise<SellMinerResult> => {
      if (!userIdRef.current) {
        return { success: false, message: "Необходимо войти в аккаунт" };
      }
      if (savingRef.current) {
        return { success: false, message: "Идёт сохранение — попробуйте через секунду" };
      }
      const persisted = await persistBalance();
      if (!persisted) {
        return { success: false, message: "Не удалось сохранить накопленный OVK — попробуйте ещё раз" };
      }
      savingRef.current = true;
      try {
        const result = await sellMiner(userMinerId);
        if (result.success && result.amount !== undefined && result.newBalance !== undefined) {
          const amount = result.amount;
          const serverBalance = result.newBalance;
          balanceRef.current += amount;
          setSavedBalance(serverBalance);
          setLastSavedAt(Date.now());
          setProfile((prev) => (prev ? { ...prev, balance_ovk: balanceRef.current } : prev));
          setUserMiners((prev) => prev.filter((um) => um.id !== userMinerId));
        } else if (!result.success && userIdRef.current) {
          await fetchUserMiners(userIdRef.current);
        }
        return result;
      } catch {
        return { success: false, message: "Ошибка соединения" };
      } finally {
        savingRef.current = false;
      }
    },
    [persistBalance, fetchUserMiners]
  );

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

  const refreshGenerators = useCallback(async () => {
    if (user) {
      await fetchUserGenerators(user.id);
    }
  }, [user, fetchUserGenerators]);

  const refreshBoosts = useCallback(async () => {
    if (user) {
      await fetchBoosts(user.id);
    }
  }, [user, fetchBoosts]);

  const refreshDecor = useCallback(async () => {
    if (user) {
      await fetchDecor(user.id);
    }
  }, [user, fetchDecor]);

  const dismissOfflineReport = useCallback(() => setOfflineReport(null), []);

  const updateBalance = useCallback((newBalance: number) => {
    balanceRef.current = newBalance;
    setSavedBalance(newBalance);
    lastUpdateRef.current = Date.now();
    setProfile((prev) => (prev ? { ...prev, balance_ovk: newBalance } : null));
  }, []);

  const updateProfile = useCallback((updates: Partial<Profile>) => {
    setProfile((prev) => (prev ? { ...prev, ...updates } : null));
    if (updates.balance_ovk !== undefined) {
      balanceRef.current = updates.balance_ovk;
      setSavedBalance(updates.balance_ovk);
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

  const addUserGenerator = useCallback((userGenerator: UserGenerator) => {
    setUserGenerators((prev) => [...prev, userGenerator]);
  }, []);

  const updateUserGenerator = useCallback(
    (id: string, updates: Partial<UserGenerator>) => {
      setUserGenerators((prev) =>
        prev.map((ug) => (ug.id === id ? { ...ug, ...updates } : ug))
      );
    },
    []
  );

  const removeUserGenerator = useCallback((id: string) => {
    setUserGenerators((prev) => prev.filter((ug) => ug.id !== id));
  }, []);

  const stats = profile
    ? getOfficeStats(
        userMiners,
        miners,
        getMinerCapacity(profile),
        userGenerators,
        generators,
        profile.unlocked_gen_slots,
        { boostPercent: 0, decorPercent }
      )
    : null;

  const value: GameContextValue = {
    user,
    profile,
    miners,
    userMiners,
    generators,
    userGenerators,
    isLoading,
    error,
    stats,
    boosts,
    decorCatalog,
    rackCatalog,
    userDecor,
    offlineReport,
    lastSavedAt,
    savedBalance,
    claimEarnings,
    sellUserMiner,
    dismissOfflineReport,
    refreshBoosts,
    refreshDecor,
    refreshCatalogs,
    setUserDecor,
    refreshProfile,
    refreshMiners,
    refreshGenerators,
    updateBalance,
    updateProfile,
    addUserMiner,
    updateUserMiner,
    removeUserMiner,
    addUserGenerator,
    updateUserGenerator,
    removeUserGenerator,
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
