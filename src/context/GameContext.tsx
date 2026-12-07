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
import {
  recordEarnings,
  sellGenerator,
  upgradeGeneratorLevel,
  upgradeMinerLevel,
  type IBalanceOpResult,
} from "@/actions/progression";
import { mergeIntoMiner, type IMergeIntoResult } from "@/actions/inventory";
import { getOfficeStats, getOvkPerSecond } from "@/lib/game/economy";
import { DEFAULT_DECOR_CATALOG, getDecorBonusPercent } from "@/lib/game/decor";
import { getMinerCapacity } from "@/lib/game/placement";
import { saveSnapshot } from "@/lib/game/local-save";
import { hasSignificantEarnings } from "@/lib/game/offline";
import type { User } from "@supabase/supabase-js";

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
  upgradeUserMiner: (userMinerId: string) => Promise<IBalanceOpResult>;
  mergeUserMiner: (mainId: string, donorIds: string[]) => Promise<IMergeIntoResult>;
  upgradeUserGenerator: (userGeneratorId: string) => Promise<IBalanceOpResult>;
  sellUserGenerator: (userGeneratorId: string) => Promise<IBalanceOpResult>;
  claimReward: (op: () => Promise<IBalanceOpResult>) => Promise<IBalanceOpResult>;
  runBalanceOp: <T extends { success: boolean; message: string; newBalance?: number }>(
    op: () => Promise<T>
  ) => Promise<T | { success: false; message: string }>;
  refreshLevel: () => Promise<void>;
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
  const savedBalanceRef = useRef(0);
  const markSaved = useCallback((value: number) => {
    savedBalanceRef.current = value;
    setSavedBalance(value);
  }, []);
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

  const applyLevel = useCallback((exp?: number, level?: number) => {
    if (exp === undefined && level === undefined) return;
    setProfile((prev) => {
      if (!prev) return prev;
      const next = { ...prev };
      if (exp !== undefined && Number.isFinite(exp)) next.exp = exp;
      if (level !== undefined && Number.isFinite(level)) next.player_level = Math.max(level, 1);
      return next;
    });
  }, []);

  const persistBalance = useCallback(async (isClaim = false): Promise<boolean> => {
    const userId = userIdRef.current;
    if (!userId || savingRef.current) return false;
    savingRef.current = true;
    const snapshot = balanceRef.current;
    const earned = Math.max(0, snapshot - savedBalanceRef.current);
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
      markSaved(snapshot);
      if (earned > 0 || isClaim) {
        void recordEarnings(earned, isClaim)
          .then((res) => {
            if (res) applyLevel(res.exp, res.level);
          })
          .catch(() => undefined);
      }
      return true;
    } catch (err) {
      console.error("Sync error:", err);
      return false;
    } finally {
      savingRef.current = false;
    }
  }, [supabase, markSaved, applyLevel]);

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

  const fetchProfile = useCallback(async (userId: string, withSync = true): Promise<boolean> => {
    try {
      if (withSync) try {
        const { data: syncData, error: syncError } = await supabase.rpc("sync_player_state", {
          p_user_id: userId,
        });

        if (!syncError) {
          const syncResult = syncData as Array<{
            offline_earnings: number;
            minutes_offline: number;
          }> | null;
          const earnings = Number(syncResult?.[0]?.offline_earnings ?? 0);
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

      const serverBalance = Number(profileData.balance_ovk);
      if (withSync) {
        balanceRef.current = serverBalance;
        lastUpdateRef.current = Date.now();
      } else {
        balanceRef.current += serverBalance - savedBalanceRef.current;
      }
      markSaved(serverBalance);
      setProfile({ ...profileData, balance_ovk: balanceRef.current });
      return true;
    } catch (err) {
      console.error("Exception fetching profile:", err);
      setError("Ошибка загрузки профиля");
      return false;
    }
  }, [supabase, markSaved]);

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

        userIdRef.current = authUser?.id ?? null;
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
      const nextUser = session?.user ?? null;
      const previousId = userIdRef.current;
      userIdRef.current = nextUser?.id ?? null;
      setUser(nextUser);

      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT") return;

      if (nextUser && nextUser.id !== previousId) {
        const sessionUser = nextUser;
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
            fetchProfile(sessionUser.id),
            fetchUserMiners(sessionUser.id),
            fetchUserGenerators(sessionUser.id),
            fetchBoosts(sessionUser.id),
            fetchDecor(sessionUser.id),
          ]);
        } finally {
          setIsLoading(false);
        }
      } else if (!nextUser) {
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

  useEffect(() => {
    if (!profile || userMiners.length === 0) {
      ratePerMinuteRef.current = 0;
      lastUpdateRef.current = Date.now();
      return;
    }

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
  }, [profile?.id, userMiners, miners, userGenerators, generators, profile?.office_slots, profile?.rack_count, profile?.rack_layout, profile?.unlocked_gen_slots, decorPercent]);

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
  }, [user?.id, profile?.id, persistBalance]);

  const claimEarnings = useCallback(async (): Promise<boolean> => {
    if (balanceRef.current - savedBalance <= 0) return false;
    return persistBalance(true);
  }, [persistBalance, savedBalance]);

  const runBalanceOperation = useCallback(
    async <T extends { success: boolean; message: string; newBalance?: number }>(
      op: () => Promise<T>,
      onSuccess?: (result: T) => void
    ): Promise<T | { success: false; message: string }> => {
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
      const persistedSnapshot = savedBalanceRef.current;
      savingRef.current = true;
      try {
        const result = await op();
        if (result.success && result.newBalance !== undefined && Number.isFinite(result.newBalance)) {
          const delta = result.newBalance - persistedSnapshot;
          balanceRef.current += delta;
          markSaved(result.newBalance);
          setLastSavedAt(Date.now());
          setProfile((prev) => (prev ? { ...prev, balance_ovk: balanceRef.current } : prev));
          onSuccess?.(result);
        }
        return result;
      } catch {
        return { success: false, message: "Ошибка соединения" };
      } finally {
        savingRef.current = false;
      }
    },
    [persistBalance, markSaved]
  );

  const sellUserMiner = useCallback(
    async (userMinerId: string): Promise<SellMinerResult> => {
      const result = await runBalanceOperation(
        () => sellMiner(userMinerId),
        () => setUserMiners((prev) => prev.filter((um) => um.id !== userMinerId))
      );
      if (!result.success && userIdRef.current) {
        await fetchUserMiners(userIdRef.current);
      }
      return result;
    },
    [runBalanceOperation, fetchUserMiners]
  );

  const upgradeUserMiner = useCallback(
    (userMinerId: string): Promise<IBalanceOpResult> =>
      runBalanceOperation(
        () => upgradeMinerLevel(userMinerId),
        (r) => {
          setUserMiners((prev) =>
            prev.map((um) => (um.id === userMinerId ? { ...um, upgrade_level: r.upgradeLevel ?? um.upgrade_level } : um))
          );
          applyLevel(r.exp, r.level);
        }
      ),
    [runBalanceOperation, applyLevel]
  );

  const mergeUserMiner = useCallback(
    async (mainId: string, donorIds: string[]): Promise<IMergeIntoResult> => {
      let result: IMergeIntoResult;
      try {
        result = await mergeIntoMiner(mainId, donorIds);
      } catch {
        result = { success: false, message: "Ошибка соединения" };
      }
      if (result.success && result.newMinerId !== undefined) {
        const newMinerId = result.newMinerId;
        const removed = new Set(donorIds);
        setUserMiners((prev) =>
          prev
            .filter((um) => !removed.has(um.id))
            .map((um) =>
              um.id === mainId
                ? {
                    ...um,
                    miner_id: newMinerId,
                    upgrade_level: 0,
                    miner: miners.find((m) => m.id === newMinerId) ?? um.miner,
                  }
                : um
            )
        );
        applyLevel(result.exp, result.level);
      }
      if (userIdRef.current) void fetchUserMiners(userIdRef.current);
      return result;
    },
    [miners, applyLevel, fetchUserMiners]
  );

  const upgradeUserGenerator = useCallback(
    (userGeneratorId: string): Promise<IBalanceOpResult> =>
      runBalanceOperation(
        () => upgradeGeneratorLevel(userGeneratorId),
        (r) => {
          setUserGenerators((prev) =>
            prev.map((ug) => (ug.id === userGeneratorId ? { ...ug, upgrade_level: r.upgradeLevel ?? ug.upgrade_level } : ug))
          );
          applyLevel(r.exp, r.level);
        }
      ),
    [runBalanceOperation, applyLevel]
  );

  const sellUserGenerator = useCallback(
    async (userGeneratorId: string): Promise<IBalanceOpResult> => {
      const result = await runBalanceOperation(
        () => sellGenerator(userGeneratorId),
        () => setUserGenerators((prev) => prev.filter((ug) => ug.id !== userGeneratorId))
      );
      if (!result.success && userIdRef.current) {
        await fetchUserGenerators(userIdRef.current);
      }
      return result;
    },
    [runBalanceOperation, fetchUserGenerators]
  );

  const claimReward = useCallback(
    (op: () => Promise<IBalanceOpResult>): Promise<IBalanceOpResult> =>
      runBalanceOperation(op, (r) => applyLevel(r.exp, r.level)),
    [runBalanceOperation, applyLevel]
  );

  const refreshLevel = useCallback(async () => {
    const userId = userIdRef.current;
    if (!userId) return;
    const { data, error: levelError } = await supabase
      .from("profiles")
      .select("exp, player_level")
      .eq("id", userId)
      .maybeSingle();
    if (!levelError && data) {
      applyLevel(Number((data as { exp?: number }).exp ?? 0), Number((data as { player_level?: number }).player_level ?? 1));
    }
  }, [supabase, applyLevel]);

  useEffect(() => {
    if (!user?.id) return;
    const id = setInterval(() => void refreshLevel(), 60_000);
    const onFocus = () => void refreshLevel();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [user?.id, refreshLevel]);

  const refreshProfile = useCallback(async () => {
    if (user) {
      await fetchProfile(user.id, false);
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
    markSaved(newBalance);
    lastUpdateRef.current = Date.now();
    setProfile((prev) => (prev ? { ...prev, balance_ovk: newBalance } : null));
  }, [markSaved]);

  const updateProfile = useCallback((updates: Partial<Profile>) => {
    setProfile((prev) => (prev ? { ...prev, ...updates } : null));
    if (updates.balance_ovk !== undefined) {
      balanceRef.current = updates.balance_ovk;
      markSaved(updates.balance_ovk);
      lastUpdateRef.current = Date.now();
    }
  }, [markSaved]);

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
    upgradeUserMiner,
    mergeUserMiner,
    upgradeUserGenerator,
    sellUserGenerator,
    claimReward,
    runBalanceOp: runBalanceOperation,
    refreshLevel,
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
