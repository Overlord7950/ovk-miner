"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { getClient, getSupabaseConfigProblems, isSupabaseConfigured } from "@/lib/supabase/client";
import { describeSupabaseError } from "@/lib/supabase/schema";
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
  IBufferView,
} from "@/types/game";
import { sellMiner } from "@/actions/miners";
import {
  sellGenerator,
  upgradeGeneratorLevel,
  upgradeMinerLevel,
  type IBalanceOpResult,
} from "@/actions/progression";
import { mergeIntoMiner, type IMergeIntoResult } from "@/actions/inventory";
import {
  activateBoost,
  claimBuffer,
  getOfficeState,
  releaseMinerBuffer,
  releaseFullMiners,
  type IBoostResult,
  type IClaimBufferResult,
} from "@/actions/economy";
import { getOfficeStats } from "@/lib/game/economy";
import {
  autoFillSlots,
  buyCooler,
  disassembleMiners,
  getOfficeSystems,
  prestigeMigrate,
  serviceOffice,
  setPoolMode,
  upgradeMinerWithParts,
  type ISystemsResult,
} from "@/actions/systems";
import { DEFAULT_SYSTEMS, POOL_MODE_INFO, type IOfficeSystems, type TPoolMode } from "@/lib/game/systems";
import {
  BOOST_PERCENT,
  getAveragePlacedTier,
  getBufferCap,
  getClaimExpPreview,
  isBufferClaimable,
  projectMinerBuffer,
  type IMinerBufferProjection,
  type IMinerBufferSnapshot,
  getBufferFill,
  getMinerReleaseGain,
  isBufferFull,
  projectBuffer,
  OFFICE_SYNC_TIMEOUT_MS,
  withTimeout,
} from "@/lib/game/buffer";
import { DEFAULT_DECOR_CATALOG, getDecorBonusPercent } from "@/lib/game/decor";
import { getMinerCapacity } from "@/lib/game/placement";
import { hasSignificantEarnings } from "@/lib/game/offline";
import type { User } from "@supabase/supabase-js";

const OFFICE_SYNC_INTERVAL_MS = 60_000;

interface IOfficeSnapshot {
  amount: number;
  at: number;
  boostUntil: number | null;
  boostReadyAt: number | null;
  lastClaimAt: string | null;
  lastClaimMs: number | null;
  ready: boolean;
  pool: number;
  miners: IMinerBufferSnapshot[] | null;
}

const EMPTY_OFFICE: IOfficeSnapshot = {
  amount: 0,
  at: Date.now(),
  boostUntil: null,
  boostReadyAt: null,
  lastClaimAt: null,
  lastClaimMs: null,
  ready: false,
  pool: 0,
  miners: null,
};

function toClientTime(value: string | null | undefined, offset: number): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? t - offset : null;
}
interface GameContextValue extends GameState {
  user: User | null;
  stats: OfficeStats | null;
  boosts: ActiveBoost[];
  decorCatalog: DecorItem[];
  rackCatalog: RackItem[];
  userDecor: UserDecor[];
  offlineReport: OfflineReport | null;
  lastSavedAt: number | null;
  buffer: IBufferView;
  minerBuffers: Record<string, IMinerBufferProjection>;
  systems: IOfficeSystems;
  refreshSystems: () => Promise<void>;
  changePoolMode: (mode: TPoolMode) => Promise<ISystemsResult>;
  serviceOfficeNow: (useParts: boolean) => Promise<ISystemsResult>;
  buyOfficeCooler: () => Promise<ISystemsResult>;
  disassembleUserMiners: (ids: string[]) => Promise<ISystemsResult>;
  upgradeUserMinerWithParts: (userMinerId: string) => Promise<ISystemsResult>;
  autoFillOffice: () => Promise<ISystemsResult>;
  migrateDataCenter: () => Promise<ISystemsResult>;
  claimEarnings: () => Promise<IClaimBufferResult>;
  releaseMiner: (userMinerId: string) => Promise<IClaimBufferResult>;
  releaseFullBuffers: () => Promise<IClaimBufferResult>;
  activateMiningBoost: () => Promise<IBoostResult>;
  refreshOfficeState: () => Promise<void>;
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
  const [office, setOffice] = useState<IOfficeSnapshot>(EMPTY_OFFICE);
  const [officeSyncError, setOfficeSyncError] = useState<string | null>(null);
  const [officeSyncing, setOfficeSyncing] = useState(false);
  const officeSyncSeq = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  const [systems, setSystems] = useState<IOfficeSystems>(DEFAULT_SYSTEMS);
  const userIdRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const rateRef = useRef(0);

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

  const applyOfficeState = useCallback((data: {
    pool: number;
    miners: IMinerBufferSnapshot[] | null;
    amount: number;
    balance: number;
    boostUntil: string | null;
    boostReadyAt: string | null;
    lastClaimAt: string | null;
    serverNow: string;
  }) => {
    const serverNow = Date.parse(data.serverNow);
    const offset = Number.isFinite(serverNow) ? serverNow - Date.now() : 0;
    setOffice({
      amount: Math.max(0, data.amount),
      at: Date.now(),
      boostUntil: toClientTime(data.boostUntil, offset),
      boostReadyAt: toClientTime(data.boostReadyAt, offset),
      lastClaimAt: data.lastClaimAt,
      lastClaimMs: toClientTime(data.lastClaimAt, offset),
      ready: true,
      pool: data.pool,
      miners: data.miners,
    });
    setLastSavedAt(Date.now());
    setProfile((prev) => (prev ? { ...prev, balance_ovk: data.balance } : prev));
  }, []);

  const refreshSystems = useCallback(async (): Promise<void> => {
    if (!userIdRef.current) return;
    try {
      const res = await getOfficeSystems();
      if (res.data) {
        const data = res.data;
        setSystems(data);
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                parts: data.parts,
                prestige_level: data.prestigeLevel,
                cooling_level: data.coolingLevel,
                pool_mode: data.poolMode,
                pool_mode_at: data.poolModeAt,
                serviced_at: data.servicedAt,
              }
            : prev
        );
      }
    } catch {
    }
  }, []);

  const refreshOfficeState = useCallback(async (): Promise<void> => {
    if (!userIdRef.current) return;
    const seq = ++officeSyncSeq.current;
    setOfficeSyncing(true);
    try {
      const [res] = await withTimeout(
        Promise.all([getOfficeState(), refreshSystems()]),
        OFFICE_SYNC_TIMEOUT_MS,
        "Сервер не ответил за 12 секунд"
      );
      if (seq !== officeSyncSeq.current) return;
      if (res.data) {
        applyOfficeState(res.data);
        setOfficeSyncError(null);
      } else {
        setOfficeSyncError(res.error ?? "Не удалось получить состояние буфера");
      }
    } catch (err) {
      if (seq !== officeSyncSeq.current) return;
      setOfficeSyncError(err instanceof Error && err.message ? err.message : "Ошибка соединения");
    } finally {
      if (seq === officeSyncSeq.current) setOfficeSyncing(false);
    }
  }, [applyOfficeState, refreshSystems]);
  const refreshOfficeStateRef = useRef(refreshOfficeState);
  refreshOfficeStateRef.current = refreshOfficeState;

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
        setError(describeSupabaseError(fetchError, "Ошибка загрузки каталога майнеров"));
        return false;
      }

      if (!data || data.length === 0) {
        console.warn("No miners found in database");
        setError("Каталог майнеров пуст. Выполните supabase/schema.sql в Supabase SQL Editor (он заполняет таблицу miners).");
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
        console.error(describeSupabaseError(fetchError, "Ошибка загрузки генераторов"), fetchError);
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
          setError(describeSupabaseError(fetchError, "Ошибка загрузки профиля"));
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

      setProfile({ ...profileData, balance_ovk: Number(profileData.balance_ovk) });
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
        setError(describeSupabaseError(fetchError, "Ошибка загрузки ваших майнеров"));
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
          getSupabaseConfigProblems().map((p) => `• ${p}`).join("\n") +
          "\nПосле правки перезапустите dev-сервер."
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
        setOffice(EMPTY_OFFICE);
        setOfficeSyncError(null);
        setSystems(DEFAULT_SYSTEMS);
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

  const decorPercent = getDecorBonusPercent(userDecor, decorCatalog);

  const boostActive = office.boostUntil !== null && office.boostUntil > now;

  const baseStats = profile
    ? getOfficeStats(
        userMiners,
        miners,
        getMinerCapacity(profile),
        userGenerators,
        generators,
        profile.unlocked_gen_slots,
        { boostPercent: 0, decorPercent, systemMultiplier: systems.systemMult }
      )
    : null;
  const baseRate = baseStats?.effectiveOvkPerMinute ?? 0;

  useEffect(() => {
    const prevRate = rateRef.current;
    rateRef.current = baseRate;
    if (prevRate === baseRate) return;
    setOffice((prev) => {
      if (!prev.ready || prev.miners) return prev;
      const at = Date.now();
      return { ...prev, amount: projectBuffer(prev, prevRate, at), at };
    });
    const id = setTimeout(() => void refreshOfficeStateRef.current(), 600);
    return () => clearTimeout(id);
  }, [baseRate]);

  useEffect(() => {
    if (!user?.id) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id || !profile?.id) return;
    void refreshOfficeState();
    const id = setInterval(() => void refreshOfficeState(), OFFICE_SYNC_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshOfficeState();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user?.id, profile?.id, refreshOfficeState]);

  const bufferCap = getBufferCap(baseRate);
  const bufferAmount = office.ready ? projectBuffer(office, baseRate, now) : 0;
  const minerCapacity = profile ? getMinerCapacity(profile) : 0;
  const bufferAvgTier = getAveragePlacedTier(
    (baseStats?.placedMiners ?? [])
      .filter((um) => um.slot_index !== null && um.slot_index < minerCapacity)
      .map((um) => um.miner?.tier ?? 1)
  );
  const minerBuffers: Record<string, IMinerBufferProjection> = {};
  let minerTotal = 0;
  let minerCap = 0;
  let minerRate = 0;
  let minerExp = 0;
  let fullMiners = 0;
  let activeMiners = 0;
  const poolExpFactor = POOL_MODE_INFO[systems.poolMode]?.exp ?? 1;
  if (office.ready && office.miners) {
    for (const snap of office.miners) {
      const view = projectMinerBuffer(snap, office.at, now, office.boostUntil);
      minerBuffers[snap.userMinerId] = view;
      minerTotal += view.amount;
      minerRate += view.rate;
      minerExp += getMinerReleaseGain(view.expFull, view.amount, view.cap, poolExpFactor);
      if (view.rate > 0) {
        activeMiners += 1;
        minerCap += view.cap;
        if (view.isFull) fullMiners += 1;
      } else {
        minerCap += view.amount;
      }
    }
  }
  const perMiner = office.ready && office.miners !== null;
  const officeAmount = perMiner ? office.pool + minerTotal : bufferAmount;
  const officeCap = perMiner ? office.pool + minerCap : bufferCap;
  const bufferClaimable = office.ready && isBufferClaimable(officeAmount);
  const buffer: IBufferView = {
    amount: officeAmount,
    cap: officeCap,
    rate: (perMiner ? minerRate : baseRate) * (boostActive ? 1 + BOOST_PERCENT / 100 : 1),
    fill: getBufferFill(officeAmount, officeCap),
    isFull: perMiner ? activeMiners > 0 && fullMiners === activeMiners : isBufferFull(officeAmount, officeCap),
    ready: office.ready,
    boostActive,
    boostUntil: office.boostUntil,
    boostReadyAt: office.boostReadyAt,
    lastClaimAt: office.lastClaimAt,
    claimable: bufferClaimable,
    claimExp: !bufferClaimable
      ? 0
      : perMiner
      ? minerExp
      : getClaimExpPreview(officeAmount, bufferAvgTier, office.lastClaimMs, now),
    avgTier: bufferAvgTier,
    perMiner,
    pool: perMiner ? office.pool : 0,
    fullMiners,
    syncError: office.ready ? null : officeSyncError,
    syncing: officeSyncing,
  };


  const claimEarnings = useCallback(async (): Promise<IClaimBufferResult> => {
    if (!userIdRef.current) return { success: false, message: "Необходимо войти в аккаунт" };
    if (busyRef.current) return { success: false, message: "Операция уже выполняется" };
    busyRef.current = true;
    try {
      const result = await withTimeout(claimBuffer(), OFFICE_SYNC_TIMEOUT_MS + 8_000, "Сервер не ответил — проверьте баланс через минуту");
      if (result.success) {
        const at = Date.now();
        const stamp = new Date().toISOString();
        setOffice((prev) => ({
          ...prev,
          amount: 0,
          at,
          pool: 0,
          lastClaimAt: stamp,
          lastClaimMs: at,
          miners: prev.miners
            ? prev.miners.map((m) => {
                const projected = projectMinerBuffer(m, prev.at, at, prev.boostUntil);
                return { ...m, amount: 0, rate: projected.rate, lastReleaseAt: stamp };
              })
            : null,
        }));
        if (result.newBalance !== undefined) {
          const nb = result.newBalance;
          setProfile((prev) => (prev ? { ...prev, balance_ovk: nb } : prev));
        }
        applyLevel(result.exp, result.level);
        setLastSavedAt(at);
        void refreshOfficeState();
      }
      return result;
    } catch (err) {
      void refreshOfficeState();
      return { success: false, message: err instanceof Error && err.message ? err.message : "Ошибка соединения" };
    } finally {
      busyRef.current = false;
    }
  }, [applyLevel, refreshOfficeState]);

  const releaseMiner = useCallback(async (userMinerId: string): Promise<IClaimBufferResult> => {
    if (!userIdRef.current) return { success: false, message: "Необходимо войти в аккаунт" };
    if (busyRef.current) return { success: false, message: "Операция уже выполняется" };
    busyRef.current = true;
    try {
      const result = await releaseMinerBuffer(userMinerId);
      if (result.success) {
        const at = Date.now();
        const stamp = new Date().toISOString();
        setOffice((prev) => {
          if (!prev.miners) return prev;
          const miners = prev.miners.map((m) => {
            const projected = projectMinerBuffer(m, prev.at, at, prev.boostUntil);
            return m.userMinerId === userMinerId
              ? { ...m, amount: 0, lastReleaseAt: stamp }
              : { ...m, amount: projected.amount };
          });
          return { ...prev, miners, at };
        });
        if (result.newBalance !== undefined) {
          const nb = result.newBalance;
          setProfile((prev) => (prev ? { ...prev, balance_ovk: nb } : prev));
        }
        applyLevel(result.exp, result.level);
        setLastSavedAt(at);
        void refreshOfficeState();
      }
      return result;
    } catch {
      return { success: false, message: "Ошибка соединения" };
    } finally {
      busyRef.current = false;
    }
  }, [applyLevel, refreshOfficeState]);

  const releaseFullBuffers = useCallback(async (): Promise<IClaimBufferResult> => {
    if (!userIdRef.current) return { success: false, message: "Необходимо войти в аккаунт" };
    if (busyRef.current) return { success: false, message: "Операция уже выполняется" };
    busyRef.current = true;
    try {
      const result = await releaseFullMiners();
      if (result.success) {
        if (result.newBalance !== undefined) {
          const nb = result.newBalance;
          setProfile((prev) => (prev ? { ...prev, balance_ovk: nb } : prev));
        }
        applyLevel(result.exp, result.level);
        setLastSavedAt(Date.now());
        await refreshOfficeState();
      }
      return result;
    } catch {
      return { success: false, message: "Ошибка соединения" };
    } finally {
      busyRef.current = false;
    }
  }, [applyLevel, refreshOfficeState]);

  const activateMiningBoost = useCallback(async (): Promise<IBoostResult> => {
    if (!userIdRef.current) return { success: false, message: "Необходимо войти в аккаунт" };
    if (busyRef.current) return { success: false, message: "Операция уже выполняется" };
    busyRef.current = true;
    try {
      const result = await activateBoost();
      if (result.success) await refreshOfficeState();
      return result;
    } catch {
      return { success: false, message: "Ошибка соединения" };
    } finally {
      busyRef.current = false;
    }
  }, [refreshOfficeState]);

  const runBalanceOperation = useCallback(
    async <T extends { success: boolean; message: string; newBalance?: number }>(
      op: () => Promise<T>,
      onSuccess?: (result: T) => void
    ): Promise<T | { success: false; message: string }> => {
      if (!userIdRef.current) {
        return { success: false, message: "Необходимо войти в аккаунт" };
      }
      if (busyRef.current) {
        return { success: false, message: "Операция уже выполняется — попробуйте через секунду" };
      }
      busyRef.current = true;
      try {
        const result = await op();
        if (result.success) {
          if (result.newBalance !== undefined && Number.isFinite(result.newBalance)) {
            const nb = result.newBalance;
            setProfile((prev) => (prev ? { ...prev, balance_ovk: nb } : prev));
          }
          onSuccess?.(result);
          void refreshOfficeState();
        }
        return result;
      } catch {
        return { success: false, message: "Ошибка соединения" };
      } finally {
        busyRef.current = false;
      }
    },
    [refreshOfficeState]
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
        const partsLeft = result.newParts;
        if (typeof partsLeft === "number") setProfile((p) => (p ? { ...p, parts: partsLeft } : p));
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
    setProfile((prev) => (prev ? { ...prev, balance_ovk: newBalance } : null));
  }, []);

  const updateProfile = useCallback((updates: Partial<Profile>) => {
    setProfile((prev) => (prev ? { ...prev, ...updates } : null));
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

  const stats = profile && boostActive
    ? getOfficeStats(
        userMiners,
        miners,
        getMinerCapacity(profile),
        userGenerators,
        generators,
        profile.unlocked_gen_slots,
        { boostPercent: BOOST_PERCENT, decorPercent, systemMultiplier: systems.systemMult }
      )
    : baseStats;

  const runSystemsOp = useCallback(
    async (op: () => Promise<ISystemsResult>, after?: (r: ISystemsResult) => void): Promise<ISystemsResult> => {
      const result = await runBalanceOperation(op, (r) => {
        if (r.parts !== undefined) {
          const parts = r.parts;
          setSystems((prev) => ({ ...prev, parts }));
          setProfile((prev) => (prev ? { ...prev, parts } : prev));
        }
        applyLevel(r.exp, r.level);
        after?.(r);
      });
      if (result.success) void refreshSystems();
      return result as ISystemsResult;
    },
    [runBalanceOperation, applyLevel, refreshSystems]
  );

  const changePoolMode = useCallback(
    (mode: TPoolMode) =>
      runSystemsOp(
        () => setPoolMode(mode),
        (r) => setSystems((prev) => ({ ...prev, poolMode: r.poolMode ?? prev.poolMode, poolModeAt: r.poolModeAt ?? prev.poolModeAt }))
      ),
    [runSystemsOp]
  );

  const serviceOfficeNow = useCallback(
    (useParts: boolean) =>
      runSystemsOp(
        () => serviceOffice(useParts),
        () => setSystems((prev) => ({ ...prev, servicedAt: new Date().toISOString() }))
      ),
    [runSystemsOp]
  );

  const buyOfficeCooler = useCallback(
    () =>
      runSystemsOp(buyCooler, (r) =>
        setSystems((prev) => ({ ...prev, coolingLevel: r.coolingLevel ?? prev.coolingLevel }))
      ),
    [runSystemsOp]
  );

  const disassembleUserMiners = useCallback(
    async (ids: string[]) => {
      const removed = new Set(ids);
      const result = await runSystemsOp(
        () => disassembleMiners(ids),
        () => setUserMiners((prev) => prev.filter((um) => !removed.has(um.id)))
      );
      if (!result.success && userIdRef.current) void fetchUserMiners(userIdRef.current);
      return result;
    },
    [runSystemsOp, fetchUserMiners]
  );

  const upgradeUserMinerWithParts = useCallback(
    (userMinerId: string) =>
      runSystemsOp(
        () => upgradeMinerWithParts(userMinerId),
        (r) =>
          setUserMiners((prev) =>
            prev.map((um) => (um.id === userMinerId ? { ...um, upgrade_level: r.upgradeLevel ?? um.upgrade_level } : um))
          )
      ),
    [runSystemsOp]
  );

  const autoFillOffice = useCallback(async () => {
    const result = await runSystemsOp(autoFillSlots);
    if (userIdRef.current) await fetchUserMiners(userIdRef.current);
    return result;
  }, [runSystemsOp, fetchUserMiners]);

  const migrateDataCenter = useCallback(async () => {
    const result = await runSystemsOp(prestigeMigrate, (r) => {
      const level = r.prestigeLevel;
      if (level !== undefined) {
        setProfile((prev) => (prev ? { ...prev, prestige_level: level } : prev));
      }
    });
    if (result.success) void refreshOfficeState();
    return result;
  }, [runSystemsOp, refreshOfficeState]);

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
    buffer,
    minerBuffers,
    systems,
    refreshSystems,
    changePoolMode,
    serviceOfficeNow,
    buyOfficeCooler,
    disassembleUserMiners,
    upgradeUserMinerWithParts,
    autoFillOffice,
    migrateDataCenter,
    claimEarnings,
    releaseMiner,
    releaseFullBuffers,
    activateMiningBoost,
    refreshOfficeState,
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
