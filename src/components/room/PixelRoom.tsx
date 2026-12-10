"use client";

import { OfficeHud } from "./OfficeHud";
import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getHeatState } from "@/lib/game/systems";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { RoomInventory } from "./RoomInventory";
import { RackInventoryList } from "./RackInventoryList";
import { MinerScrapCard } from "@/components/office/MinerScrapCard";
import { PixelCrateIcon } from "@/components/office/InventoryDock";
import { useOfficeUi } from "@/context/OfficeUiContext";
import { RoomRacks } from "./RoomRacks";
import { RoomDecor } from "./RoomDecor";
import { SceneSlot, type ISlotScene } from "./SceneSlot";
import { MinerInfoCard } from "./MinerInfoCard";
import { MergeConfirmDialog, type IMergePreview } from "./MergeConfirmDialog";
import { RoomUnlockDialog } from "./RoomUnlockDialog";
import { getRoomInfo, type TRoomUnlockMethod } from "@/lib/game/rooms";
import { GeneratorInfoCard } from "./GeneratorInfoCard";
import { cn } from "@/lib/utils";
import { formatOVK, formatPower, formatOVKRate } from "@/lib/utils";
import type { UserMiner } from "@/types/game";
import { AlertTriangle, ShoppingBag, ChevronLeft, ChevronRight, Lock, Zap, X, CheckCircle2 } from "lucide-react";
import { FloorGenerator } from "@/components/generators/FloorGenerator";
import { placeMiner, switchRoom, unlockRoom } from "@/actions/miners";
import { upgradeGeneratorSlots } from "@/actions/generators";
import { getGeneratorSlotUpgradeCost } from "@/lib/game/economy";
import { getMergePartsCost, getMergePlan, type IMergePlan } from "@/lib/game/merge";
import { getBufferCap } from "@/lib/game/buffer";
import { getDecorBonusPercent, getEquippedDecor } from "@/lib/game/decor";
import { getOfficeStats } from "@/lib/game/economy";
import { getUserMinerIncome } from "@/lib/game/upgrades";
import {
  getFreeSlots,
  getMinerStatus,
  getMinerCapacity,
  getRackNumberInRoom,
  getRoomOfSlot,
  getRoomSlotOffset,
  getRoomActiveSlots,
  getAllRackRanges,
} from "@/lib/game/placement";
import { useBlockTimer, BLOCK_SECONDS } from "@/hooks/useBlockTimer";
import { useSfx } from "@/hooks/useSfx";
import { useMinerPlacement } from "@/hooks/useMinerPlacement";
import { audio } from "@/lib/audio/sfx";
import { usePixelScale } from "@/hooks/usePixelScale";
import { PixelSprite } from "./PixelSprite";
import {
  ROOM_ART_W,
  ROOM_ART_H,
  FLOOR_TILE_URI,
  FLOOR_TILE_W,
  FLOOR_TILE_H,
  PLANT_FRAME,
  WALL_TILE_URI,
  WALL_TILE_W,
  WALL_TILE_H,
  WALL_SHELF_FRAME,
  getWallAcFrame,
  getFloorLampFrame,
  getWorkstationFrame,
} from "@/lib/pixel/office-sprites";

const GEN_SLOTS = 4;
const EMPTY_TARGETS = new Set<number>();
const FLOAT_INTERVAL_MS = 5000;

export function PixelRoom() {
  const {
    profile,
    stats,
    miners,
    generators,
    userGenerators,
    userMiners,
    isLoading,
    error,
    updateProfile,
    userDecor,
    decorCatalog,
    buffer,
    claimEarnings,
    releaseMiner,
    minerBuffers,
    activateMiningBoost,
    refreshMiners,
    refreshProfile,
    sellUserMiner,
    upgradeUserMiner,
    runBalanceOp,
    upgradeUserGenerator,
    sellUserGenerator,
    mergeUserMiner,
    systems,
    releaseFullBuffers,
    autoFillOffice,
    upgradeUserMinerWithParts,
  } = useGame();
  const router = useRouter();
  const [eventBusy, setEventBusy] = useState<string | null>(null);
  const { settings } = useSettings();
  const { inventoryOpen, openInventory, closeInventory, openDatacenter } = useOfficeUi();
  const [invTab, setInvTab] = useState<"miners" | "racks">("miners");
  const sfx = useSfx();
  const placement = useMinerPlacement();
  const [selectedMinerSlot, setSelectedMinerSlot] = useState<number | null>(null);
  const [armedId, setArmedId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [roomSwitching, setRoomSwitching] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [releasingId, setReleasingId] = useState<string | null>(null);
  const [boosting, setBoosting] = useState(false);
  const [minerBusyId, setMinerBusyId] = useState<string | null>(null);
  const [sellingId, setSellingId] = useState<string | null>(null);
  const [levelingId, setLevelingId] = useState<string | null>(null);
  const [focusedGenId, setFocusedGenId] = useState<string | null>(null);
  const [mergeDialog, setMergeDialog] = useState<{ mainId: string; donorIds: string[] } | null>(null);
  const [merging, setMerging] = useState(false);
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [genBusy, setGenBusy] = useState(false);
  const [genSellError, setGenSellError] = useState<string | null>(null);
  const [sellError, setSellError] = useState<string | null>(null);
  const [unlockDialog, setUnlockDialog] = useState<{ room: number; busy: TRoomUnlockMethod | null; error: string | null } | null>(null);
  const [animFrame, setAnimFrame] = useState(0);
  const [floatSlot, setFloatSlot] = useState<{ slotIndex: number; key: number; text: string } | null>(null);
  const [blockFloat, setBlockFloat] = useState<{ key: number; text: string } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [roomEl, setRoomEl] = useState<HTMLDivElement | null>(null);
  const pxScale = usePixelScale(roomEl, ROOM_ART_W, ROOM_ART_H);
  const statsRef = useRef(stats);

  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  const handleBlock = useCallback(
    (blockNumber: number) => {
      const s = statsRef.current;
      if (!s || s.effectiveOvkPerMinute <= 0) return;
      const reward = s.effectiveOvkPerMinute * (BLOCK_SECONDS / 60);
      setBlockFloat({ key: blockNumber, text: `БЛОК! +${formatOVKRate(reward)} OVK` });
      sfx("block");
    },
    [sfx]
  );
  useBlockTimer(handleBlock);

  useEffect(() => {
    if (!settings.animations) return;
    const id = setInterval(() => {
      const s = statsRef.current;
      if (!s) return;
      const powered = s.placedMiners.filter((um) => s.poweredMinerIds.has(um.id) && um.miner);
      if (powered.length === 0) return;
      const um = powered[Math.floor(Math.random() * powered.length)];
      const amount = (getUserMinerIncome(um, um.miner) * s.incomeMultiplier * FLOAT_INTERVAL_MS) / 60000;
      setFloatSlot({ slotIndex: um.slot_index as number, key: Date.now(), text: `+${formatOVKRate(amount)}` });
    }, FLOAT_INTERVAL_MS);
    return () => clearInterval(id);
  }, [settings.animations]);

  const poweredCount = stats?.poweredMinerIds.size ?? 0;
  useEffect(() => {
    if (settings.sounds) {
      audio.setHum(poweredCount);
    } else {
      audio.stopHum();
    }
  }, [poweredCount, settings.sounds]);

  useEffect(() => () => audio.stopHum(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSelectedMinerSlot(null);
      setArmedId(null);
      setFocusedId(null);
      setFocusedGenId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const currentRoom = profile?.current_room || 1;
  const playerLevel = profile?.player_level || 1;
  const room2Unlocked = profile?.room_2_unlocked || false;
  const room3Unlocked = profile?.room_3_unlocked || false;

  const canAccessRoom2 = room2Unlocked;
  const canAccessRoom3 = room3Unlocked;
  const roomInfo = getRoomInfo(currentRoom);

  useEffect(() => {
    if (!settings.animations) return;
    const interval = setInterval(() => {
      setAnimFrame((f) => (f + 1) % 4);
    }, 250);
    return () => clearInterval(interval);
  }, [settings.animations]);

  async function handleSwitchRoom(roomNum: number) {
    if (roomSwitching) return;
    if (roomNum === currentRoom) return;
    if (roomNum === 2 && !canAccessRoom2) return;
    if (roomNum === 3 && !canAccessRoom3) return;

    setRoomSwitching(true);
    const result = await switchRoom(roomNum);
    setRoomSwitching(false);

    if (result.success) {
      updateProfile({ current_room: roomNum });
    }
  }

  async function handleUnlockRoom(roomNum: number, method: TRoomUnlockMethod) {
    if (unlockDialog?.busy) return;

    setUnlockDialog({ room: roomNum, busy: method, error: null });
    const result = await runBalanceOp(() => unlockRoom(roomNum, method));

    if (result.success) {
      const gemsAfter = "newGems" in result && typeof result.newGems === "number" ? { gems: result.newGems } : {};
      sfx("block");
      placement.notify(true, result.message);
      setUnlockDialog(null);
      updateProfile({
        ...gemsAfter,
        current_room: roomNum,
        ...(roomNum === 2 ? { room_2_unlocked: true } : { room_3_unlocked: true }),
      });
    } else {
      sfx("error");
      setUnlockDialog({ room: roomNum, busy: null, error: result.message });
    }
  }

  if (isLoading) {
    return (
      <div className="rc-room-wrapper">
        <div className="rc-room rc-loading">
          <div className="rc-loader" />
        </div>
      </div>
    );
  }

  if (error || !profile || !stats) {
    return null;
  }

  const usableSlots = getMinerCapacity(profile);
  const slotMiners = new Map<number, UserMiner>(
    stats.placedMiners
      .filter((um) => um.slot_index !== null)
      .map((um) => [um.slot_index as number, um])
  );

  const unlockedGenSlots = profile.unlocked_gen_slots;
  const generatorMap = new Map(
    userGenerators.map((ug) => [
      ug.slot_index,
      {
        ...ug,
        generator: generators.find((g) => g.id === ug.generator_id),
      },
    ])
  );

  const equippedDecor = getEquippedDecor(userDecor, decorCatalog, currentRoom);
  const offMiners = stats.usedSlots - stats.poweredMinerIds.size;

  const freeSlots = getFreeSlots(userMiners, getRoomActiveSlots(profile, currentRoom));
  const activeId = draggingId ?? armedId;
  const armedMiner = activeId ? userMiners.find((um) => um.id === activeId) : undefined;
  const targetSlots = armedMiner ? new Set(freeSlots) : EMPTY_TARGETS;
  const armedName =
    armedMiner &&
    (stats.placedMiners.find((um) => um.id === armedMiner.id) ??
      stats.inventoryMiners.find((um) => um.id === armedMiner.id))?.miner?.name;
  const focusedMiner = focusedId ? stats.placedMiners.find((um) => um.id === focusedId) : undefined;

  const cancelModes = () => {
    setSelectedMinerSlot(null);
    setArmedId(null);
  };

  const commitPlacement = async (userMinerId: string, slot: number) => {
    const um = userMiners.find((m) => m.id === userMinerId);
    if (!um) return;
    const isMove = um.slot_index !== null;
    const ok = isMove
      ? await placement.move(userMinerId, slot)
      : await placement.place(userMinerId, slot);
    if (ok) {
      cancelModes();
      if (isMove) setFocusedId(userMinerId);
    }
  };

  const handleEmptyClick = (slot: number) => {
    if (armedId && userMiners.some((m) => m.id === armedId)) {
      void commitPlacement(armedId, slot);
      return;
    }
    setArmedId(null);
    sfx("click");
    setFocusedId(null);
    setSelectedMinerSlot((prev) => (prev === slot ? null : slot));
  };

  const handleMinerClick = (um: UserMiner) => {
    sfx("click");
    setFocusedGenId(null);
    if (armedId === um.id) {
      setArmedId(null);
      return;
    }
    cancelModes();
    setSellError(null);
    setFocusedId((prev) => (prev === um.id ? null : um.id));
  };

  const handleRemove = async (um: UserMiner) => {
    const ok = await placement.remove(um.id);
    if (ok) {
      if (focusedId === um.id) setFocusedId(null);
      if (armedId === um.id) setArmedId(null);
    }
  };

  const unclaimed = buffer.amount;
  const claimExp = buffer.claimExp;

  const handleClaim = async () => {
    if (claiming) return;
    if (!buffer.claimable) {
      sfx("error");
      placement.notify(false, buffer.ready ? "Буфер пуст — майнеры ещё не накопили OVK" : "Буфер синхронизируется, попробуйте через секунду");
      return;
    }
    setClaiming(true);
    const result = await claimEarnings();
    setClaiming(false);
    if (result.success) {
      sfx("block");
      const exp = result.expGained ? ` · +${result.expGained} EXP` : " · EXP — раз в 30 сек";
      placement.notify(true, `Собрано ${formatOVKRate(result.amount ?? 0)} OVK${exp}`);
    } else {
      sfx("error");
      placement.notify(false, result.message || "Не удалось собрать — попробуйте ещё раз");
    }
  };

  const handleRelease = async (um: UserMiner) => {
    if (releasingId) return;
    const view = minerBuffers[um.id];
    if (!view?.claimable) {
      sfx("error");
      placement.notify(false, "Буфер майнера пуст — он ещё не накопил OVK");
      return;
    }
    setReleasingId(um.id);
    const result = await releaseMiner(um.id);
    setReleasingId(null);
    if (result.success) {
      sfx("block");
      const exp = result.expGained ? ` · +${result.expGained} EXP` : "";
      placement.notify(true, `Освобождено ${formatOVKRate(result.amount ?? 0)} OVK${exp}`);
    } else {
      sfx("error");
      placement.notify(false, result.message || "Не удалось освободить буфер майнера");
    }
  };

  const handleBoost = async () => {
    if (boosting) return;
    setBoosting(true);
    const result = await activateMiningBoost();
    setBoosting(false);
    sfx(result.success ? "block" : "error");
    placement.notify(result.success, result.message);
  };

  const mergeBlocked = new Set<string>(
    [minerBusyId, sellingId, levelingId, placement.pendingId, draggingId].filter((v): v is string => Boolean(v))
  );
  const getPlanFor = (um: UserMiner) => getMergePlan(um, userMiners, miners, mergeBlocked);

  const slotLabelOf = (um: UserMiner) =>
    um.slot_index === null
      ? "инвентарь"
      : `комната ${getRoomOfSlot(um.slot_index)}, стеллаж #${getRackNumberInRoom(um.slot_index, profile) + 1}, слот #${um.slot_index - getRoomSlotOffset(getRoomOfSlot(um.slot_index)) + 1}`;

  const buildMergePreview = (plan: IMergePlan): IMergePreview | null => {
    if (!plan.target) return null;
    const target = plan.target;
    const donorIds = new Set(plan.donors.map((d) => d.id));
    const after = userMiners
      .filter((um) => !donorIds.has(um.id))
      .map((um) => (um.id === plan.main.id ? { ...um, miner_id: target.id, miner: target, upgrade_level: 0 } : um));
    const decorPercent = getDecorBonusPercent(userDecor, decorCatalog);
    const next = getOfficeStats(after, miners, usableSlots, userGenerators, generators, profile.unlocked_gen_slots, {
      boostPercent: 0,
      decorPercent,
      systemMultiplier: stats.systemMultiplier,
    });
    return {
      rateBefore: stats.effectiveOvkPerMinute,
      rateAfter: next.effectiveOvkPerMinute,
      powerBefore: stats.totalPowerWatts,
      powerAfter: next.totalPowerWatts,
      availablePower: next.availablePowerWatts,
      mainPoweredAfter: plan.main.slot_index === null || next.poweredMinerIds.has(plan.main.id),
      offBefore: stats.usedSlots - stats.poweredMinerIds.size,
      offAfter: next.usedSlots - next.poweredMinerIds.size,
      bufferCapBefore: getBufferCap(stats.effectiveOvkPerMinute),
      bufferCapAfter: getBufferCap(next.effectiveOvkPerMinute),
    };
  };

  const openMerge = (um: UserMiner) => {
    const plan = getPlanFor(um);
    if (!plan.ready) {
      sfx("error");
      return;
    }
    sfx("click");
    setMergeError(null);
    setMergeDialog({ mainId: um.id, donorIds: plan.donors.map((d) => d.id) });
  };

  const withChosenDonors = (plan: IMergePlan, chosen: string[]): IMergePlan => {
    const donors = chosen
      .map((id) => plan.candidates.find((c) => c.id === id))
      .filter((c): c is UserMiner => Boolean(c));
    return { ...plan, donors, ready: Boolean(plan.target) && donors.length === 2 };
  };

  const toggleMergeDonor = (id: string) => {
    setMergeError(null);
    setMergeDialog((prev) => {
      if (!prev) return prev;
      if (prev.donorIds.includes(id)) return { ...prev, donorIds: prev.donorIds.filter((d) => d !== id) };
      if (prev.donorIds.length >= 2) return { ...prev, donorIds: [prev.donorIds[1], id] };
      return { ...prev, donorIds: [...prev.donorIds, id] };
    });
  };

  const handleMergeConfirm = async () => {
    if (!mergeDialog || merging) return;
    const main = userMiners.find((um) => um.id === mergeDialog.mainId);
    if (!main) {
      setMergeDialog(null);
      return;
    }
    const plan = withChosenDonors(getPlanFor(main), mergeDialog.donorIds);
    const donorIds = plan.donors.map((d) => d.id);
    if (!plan.target || donorIds.length !== 2 || donorIds.join() !== mergeDialog.donorIds.join()) {
      setMergeError("Выберите ровно 2 донора той же модели");
      return;
    }
    const cost = getMergePartsCost(plan.target.id).total;
    if (Number(systems.parts ?? 0) < cost) {
      setMergeError(`Не хватает деталей: нужно ${cost}`);
      return;
    }
    setMerging(true);
    setMergeError(null);
    try {
      const result = await mergeUserMiner(main.id, donorIds);
      if (result.success) {
        sfx("merge");
        placement.notify(true, result.message.replace("Слияние выполнено!", `Слияние: ${plan.target.name}`));
        setMergeDialog(null);
        setFocusedId(main.slot_index !== null ? main.id : null);
      } else {
        sfx("error");
        setMergeError(result.message);
      }
    } finally {
      setMerging(false);
    }
  };

  const restoreMiner = async (userMinerId: string, slot: number) => {
    await placeMiner(userMinerId, slot).catch(() => null);
    await refreshMiners();
    await refreshProfile();
  };

  const handleSwap = async (um: UserMiner, replacementId: string) => {
    const slot = um.slot_index;
    if (slot === null || minerBusyId) return;
    setMinerBusyId(um.id);
    try {
      const removed = await placement.remove(um.id);
      if (!removed) return;
      const result = await placeMiner(replacementId, slot);
      if (!result.success) {
        sfx("error");
        placement.notify(false, result.message);
        await restoreMiner(um.id, slot);
        return;
      }
      await refreshMiners();
      await refreshProfile();
      sfx("equip");
      placement.notify(true, "Майнер заменён");
      setFocusedId(replacementId);
    } catch (err) {
      console.error("Swap error:", err);
      sfx("error");
      placement.notify(false, "Ошибка соединения");
      await refreshMiners();
    } finally {
      setMinerBusyId(null);
    }
  };

  const handleSell = async (um: UserMiner) => {
    if (sellingId || minerBusyId) return;
    setSellingId(um.id);
    setSellError(null);
    try {
      const result = await sellUserMiner(um.id);
      if (result.success) {
        sfx("buy");
        placement.notify(true, result.message);
        setFocusedId((prev) => (prev === um.id ? null : prev));
        setArmedId((prev) => (prev === um.id ? null : prev));
      } else {
        sfx("error");
        setSellError(result.message);
      }
    } finally {
      setSellingId(null);
    }
  };

  const handleLevelUp = async (um: UserMiner) => {
    if (levelingId || sellingId || minerBusyId) return;
    setLevelingId(um.id);
    try {
      const result = await upgradeUserMiner(um.id);
      if (result.success) {
        sfx("merge");
        placement.notify(true, result.message);
      } else {
        sfx("error");
        placement.notify(false, result.message);
      }
    } finally {
      setLevelingId(null);
    }
  };

  const focusedGenRaw = focusedGenId ? userGenerators.find((ug) => ug.id === focusedGenId) : undefined;
  const focusedGen = focusedGenRaw
    ? { ...focusedGenRaw, generator: generators.find((g) => g.id === focusedGenRaw.generator_id) }
    : undefined;

  const handleGenLevelUp = async (userGeneratorId: string) => {
    if (genBusy) return;
    setGenBusy(true);
    try {
      const result = await upgradeUserGenerator(userGeneratorId);
      sfx(result.success ? "merge" : "error");
      placement.notify(result.success, result.message);
    } finally {
      setGenBusy(false);
    }
  };

  const handleGenSell = async (userGeneratorId: string) => {
    if (genBusy) return;
    setGenBusy(true);
    setGenSellError(null);
    try {
      const result = await sellUserGenerator(userGeneratorId);
      if (result.success) {
        sfx("buy");
        placement.notify(true, result.message);
        setFocusedGenId(null);
      } else {
        sfx("error");
        setGenSellError(result.message);
      }
    } finally {
      setGenBusy(false);
    }
  };

  const scrollToSystems = () => {
    openDatacenter();
  };

  const runEvent = async (key: string, op: () => Promise<{ success: boolean; message: string }>) => {
    if (eventBusy) return;
    setEventBusy(key);
    try {
      const result = await op();
      sfx(result.success ? "block" : "error");
      placement.notify(result.success, result.message);
    } finally {
      setEventBusy(null);
    }
  };

  const heatState = getHeatState(systems.temp);
  const inventoryCount = stats.inventoryMiners.length;
  const boostReadyNow =
    buffer.ready && !buffer.boostActive && (buffer.boostReadyAt === null || buffer.boostReadyAt <= Date.now()) && stats.usedSlots > 0;
  const roomEvents: Array<{ key: string; tone: "gold" | "red" | "cyan" | "green"; text: string; onClick: () => void }> = [];
  if (buffer.fullMiners > 0) {
    roomEvents.push({
      key: "full",
      tone: "gold",
      text: `Буферы полны: ${buffer.fullMiners}`,
      onClick: () =>
        void runEvent("full", async () => {
          const r = await releaseFullBuffers();
          return r.success
            ? { success: true, message: `Освобождено ${r.releasedCount ?? 0} · +${formatOVKRate(r.amount ?? 0)} OVK · +${r.expGained ?? 0} EXP` }
            : r;
        }),
    });
  }
  if (heatState === "hot" || heatState === "critical") {
    roomEvents.push({ key: "heat", tone: "red", text: `Перегрев ${systems.temp.toFixed(0)}°C`, onClick: scrollToSystems });
  }
  if (stats.isPowerDeficit) {
    roomEvents.push({ key: "power", tone: "red", text: "Дефицит W — нужен генератор", onClick: () => router.push("/shop") });
  }
  if (freeSlots.length > 0 && inventoryCount > 0) {
    roomEvents.push({
      key: "fill",
      tone: "green",
      text: `Свободно слотов: ${freeSlots.length}`,
      onClick: () => void runEvent("fill", autoFillOffice),
    });
  }
  if (boostReadyNow) {
    roomEvents.push({ key: "boost", tone: "cyan", text: "Буст готов!", onClick: () => void handleBoost() });
  }

  const handlePartsUpgrade = async (um: UserMiner) => {
    if (levelingId || sellingId || minerBusyId) return;
    setLevelingId(um.id);
    try {
      const result = await upgradeUserMinerWithParts(um.id);
      sfx(result.success ? "merge" : "error");
      placement.notify(result.success, result.message);
    } finally {
      setLevelingId(null);
    }
  };

  const genSlotCost = getGeneratorSlotUpgradeCost(unlockedGenSlots);
  const handleUnlockGenSlot = () => {
    if (genBusy) return;
    if (profile.balance_ovk < genSlotCost) {
      sfx("error");
      placement.notify(false, `Нужно ${formatOVK(genSlotCost)} OVK для слота генератора #${unlockedGenSlots + 1}`);
      return;
    }
    setGenBusy(true);
    void runBalanceOp(upgradeGeneratorSlots)
      .then((result) => {
        sfx(result.success ? "buy" : "error");
        placement.notify(result.success, result.message);
        if (result.success && "newGenSlots" in result && result.newGenSlots !== undefined) {
          updateProfile({ unlocked_gen_slots: result.newGenSlots });
        }
      })
      .finally(() => setGenBusy(false));
  };

  const handleArm = (userMinerId: string | null) => {
    setSelectedMinerSlot(null);
    setFocusedId(null);
    setArmedId(userMinerId);
    if (userMinerId) closeInventory();
  };

  const handleDragStart = (userMinerId: string) => {
    setSelectedMinerSlot(null);
    setDraggingId(userMinerId);
  };

  const handleDrop = (userMinerId: string, slot: number) => {
    setDraggingId(null);
    void commitPlacement(userMinerId, slot);
  };

  const scene: ISlotScene = {
    slotMiners,
    poweredIds: stats.poweredMinerIds,
    bufferFill: buffer.fill,
    selectedSlot: selectedMinerSlot,
    targetSlots,
    movingId: activeId,
    focusedId,
    pendingId: placement.pendingId,
    landedSlot: settings.animations ? placement.landedSlot : null,
    floatSlot: settings.animations ? floatSlot : null,
    onEmptyClick: handleEmptyClick,
    onMinerClick: handleMinerClick,
    onDropMiner: handleDrop,
    onDragStartMiner: handleDragStart,
    onDragEndMiner: () => setDraggingId(null),
  };

  const handleMinerPlaced = () => {
    setSelectedMinerSlot(null);
    closeInventory();
  };

  const drawerOpen = inventoryOpen || selectedMinerSlot !== null;
  const closeDrawer = () => {
    closeInventory();
    setSelectedMinerSlot(null);
  };

  const powerPercent = stats.availablePowerWatts > 0
    ? Math.min((stats.totalPowerWatts / stats.availablePowerWatts) * 100, 100)
    : 0;

  const genSlots = Array.from({ length: GEN_SLOTS }, (_, i) => {
    const slotIndex = i + 1;
    const isUnlocked = slotIndex <= unlockedGenSlots;
    const userGen = generatorMap.get(slotIndex);
    const gen = userGen?.generator;
    return { slotIndex, isUnlocked, gen, userGen };
  });

  return (
    <>
      <OfficeHud
        stats={stats}
        buffer={buffer}
        now={Date.now()}
        isBoosting={boosting}
        onBoost={() => void handleBoost()}
        onClaim={() => void handleClaim()}
        isClaiming={claiming}
        systems={systems}
        onHeat={scrollToSystems}
      />

      <div className="rc-room-wrapper" ref={containerRef}>
        <div
          ref={setRoomEl}
          className={cn("rc-room", armedMiner && "rc-room-targeting")}
          data-frame={animFrame}
          data-room={currentRoom}
          data-wall={equippedDecor.wall?.key}
          data-floor={equippedDecor.floor?.key}
        >
          <div
            className="rc-wall"
            style={
              equippedDecor.wall?.image_url
                ? { backgroundImage: `url("${equippedDecor.wall.image_url}")`, backgroundSize: "auto 100%" }
                : !equippedDecor.wall && pxScale > 0
                ? {
                    backgroundImage: WALL_TILE_URI,
                    backgroundSize: `${WALL_TILE_W * pxScale}px ${WALL_TILE_H * pxScale}px`,
                  }
                : undefined
            }
          >
            {(equippedDecor.wall || pxScale <= 0) && <div className="rc-wall-grid" />}
            <div className="rc-baseboard" />
          </div>

          <div className="rc-dc-board">
            <span className="rc-dc-board-label">OVK/MIN</span>
            <span className={cn("rc-dc-board-value", stats.isPowerDeficit && "rc-dc-board-bad")}>
              {formatOVKRate(stats.effectiveOvkPerMinute)}
            </span>
          </div>

          {pxScale > 0 && <PixelSprite className="pxo-shelf" frame={WALL_SHELF_FRAME} scale={pxScale} />}

          {pxScale > 0 && (
            <PixelSprite
              className="pxo-ac"
              frame={getWallAcFrame(settings.animations ? animFrame : null)}
              scale={pxScale}
            />
          )}

          {pxScale > 0 && (
            <PixelSprite
              className="pxo-lamp"
              frame={getFloorLampFrame(settings.animations)}
              scale={pxScale}
            />
          )}

          <div className="rc-floor">
            <div
              className="rc-floor-planks"
              style={
                equippedDecor.floor?.image_url
                  ? { backgroundImage: `url("${equippedDecor.floor.image_url}")`, backgroundSize: "auto 50%" }
                  : !equippedDecor.floor && pxScale > 0
                  ? {
                      backgroundImage: FLOOR_TILE_URI,
                      backgroundSize: `${FLOOR_TILE_W * pxScale}px ${FLOOR_TILE_H * pxScale}px`,
                    }
                  : undefined
              }
            />
          </div>

          <RoomDecor equipped={equippedDecor} animate={settings.animations} />

          {pxScale > 0 && (
            <PixelSprite
              className="pxo-workstation"
              frame={getWorkstationFrame(animFrame, stats.isPowerDeficit)}
              scale={pxScale}
              title="Рабочее место майнера"
            />
          )}

          {pxScale > 0 && <PixelSprite className="pxo-plant" frame={PLANT_FRAME} scale={pxScale} />}

          <RoomRacks
            scene={scene}
            blockFloat={blockFloat && settings.animations ? blockFloat : null}
            onNotify={placement.notify}
            room={currentRoom}
          />

          <div className="rc-floor-gens-area">
            <div className="rc-gens-info">
              <Zap className="w-3 h-3 text-yellow-400" />
              <span className={cn(
                "rc-gens-pwr",
                stats.isPowerDeficit ? "text-red-400" : "text-green-400"
              )}>
                {formatPower(stats.totalPowerWatts)}/{formatPower(stats.availablePowerWatts)}
              </span>
              <Link href="/shop" className="rc-gens-shop" onClick={(e) => e.stopPropagation()}>
                <ShoppingBag className="w-3 h-3" />
              </Link>
            </div>
            <div className="rc-gens-row">
              {genSlots.map(({ slotIndex, isUnlocked, gen, userGen }) => (
                <div key={slotIndex} className="rc-gen-unit">
                  <FloorGenerator
                    slotIndex={slotIndex}
                    generator={gen}
                    isUnlocked={isUnlocked}
                    upgradeLevel={userGen?.upgrade_level}
                    isFocused={!!userGen && focusedGenId === userGen.id}
                    onSelect={
                      userGen && gen
                        ? () => {
                            sfx("click");
                            setFocusedId(null);
                            setGenSellError(null);
                            setFocusedGenId((prev) => (prev === userGen.id ? null : userGen.id));
                          }
                        : undefined
                    }
                    animFrame={animFrame}
                    animate={settings.animations}
                    onUnlock={!isUnlocked && slotIndex === unlockedGenSlots + 1 ? handleUnlockGenSlot : undefined}
                    unlockLabel={!isUnlocked && slotIndex === unlockedGenSlots + 1 ? formatOVK(genSlotCost) : undefined}
                  />
                  <div className="rc-gen-shadow" />
                </div>
              ))}
            </div>
          </div>

          {stats.isPowerDeficit && (
            <div className="rc-warning">
              <AlertTriangle className="w-3 h-3" />
              <span>{offMiners} × −50% · NO PWR</span>
            </div>
          )}

          {settings.roomEvents && roomEvents.length > 0 && (
            <div className="rc-events" onClick={(e) => e.stopPropagation()}>
              {roomEvents.slice(0, 3).map((ev) => (
                <button
                  key={ev.key}
                  type="button"
                  className={cn("rc-event", `rc-event-${ev.tone}`, settings.animations && "rc-event-anim")}
                  disabled={eventBusy !== null}
                  onClick={ev.onClick}
                >
                  {eventBusy === ev.key ? "…" : "!"} {ev.text}
                </button>
              ))}
            </div>
          )}

          <div className="rc-room-nav">
            <button
              className={cn("rc-nav-btn", currentRoom === 1 && "rc-nav-disabled")}
              onClick={(e) => {
                e.stopPropagation();
                if (currentRoom > 1) handleSwitchRoom(currentRoom - 1);
              }}
              disabled={currentRoom === 1 || roomSwitching}
            >
              <ChevronLeft className="w-3 h-3" />
            </button>

            <div className="rc-nav-dots">
              {[1, 2, 3].map((roomNum) => {
                const isLocked = (roomNum === 2 && !canAccessRoom2) || (roomNum === 3 && !canAccessRoom3);
                const isCurrent = roomNum === currentRoom;

                return (
                  <button
                    key={roomNum}
                    className={cn(
                      "rc-nav-dot",
                      isCurrent && "rc-dot-active",
                      isLocked && "rc-dot-locked"
                    )}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isLocked) {
                        sfx("click");
                        setUnlockDialog({ room: roomNum, busy: null, error: null });
                      } else {
                        handleSwitchRoom(roomNum);
                      }
                    }}
                    disabled={roomSwitching}
                    title={isLocked ? `Открыть: ${getRoomInfo(roomNum).name}` : getRoomInfo(roomNum).name}
                  >
                    {isLocked ? <Lock className="w-2 h-2" /> : roomNum}
                  </button>
                );
              })}
            </div>

            <button
              className={cn(
                "rc-nav-btn",
                (currentRoom === 3 || (currentRoom === 1 && !canAccessRoom2) || (currentRoom === 2 && !canAccessRoom3)) && "rc-nav-disabled"
              )}
              onClick={(e) => {
                e.stopPropagation();
                if (currentRoom < 3) {
                  const nextRoom = currentRoom + 1;
                  if ((nextRoom === 2 && canAccessRoom2) || (nextRoom === 3 && canAccessRoom3)) {
                    handleSwitchRoom(nextRoom);
                  }
                }
              }}
              disabled={currentRoom === 3 || roomSwitching}
            >
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          <div className="rc-room-label">Room {currentRoom} · {roomInfo.name}</div>
          <div className={cn("rc-room-theme", `room-theme-${roomInfo.theme}`)} aria-hidden="true">
            <span className="rc-theme-a" />
            <span className="rc-theme-b" />
            <span className="rc-theme-c" />
          </div>

          {armedMiner && (
            <div className="rc-place-banner" role="status">
              <span>
                {freeSlots.length > 0
                  ? `${armedName ?? "Майнер"}: выберите свободный слот`
                  : "Нет свободных слотов"}
              </span>
              {armedId && (
                <button
                  type="button"
                  className="rc-place-banner-cancel"
                  onClick={(e) => {
                    e.stopPropagation();
                    setArmedId(null);
                  }}
                  aria-label="Отменить"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {placement.notice && (
            <div
              key={placement.notice.key}
              className={cn("rc-place-notice", placement.notice.ok ? "rc-place-notice-ok" : "rc-place-notice-err")}
              role={placement.notice.ok ? "status" : "alert"}
              onClick={placement.dismissNotice}
            >
              {placement.notice.ok ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
              <span>{placement.notice.text}</span>
            </div>
          )}
        </div>
      </div>

      {focusedGen && focusedGen.generator && (
        <GeneratorInfoCard
          userGenerator={focusedGen}
          generator={focusedGen.generator}
          isSlotActive={focusedGen.slot_index <= unlockedGenSlots}
          availablePower={stats.availablePowerWatts}
          demandPower={stats.totalPowerWatts}
          poweredPower={stats.poweredPowerWatts}
          offMiners={offMiners}
          balance={profile.balance_ovk}
          isBusy={genBusy}
          sellError={genSellError}
          onLevelUp={() => void handleGenLevelUp(focusedGen.id)}
          onSell={() => void handleGenSell(focusedGen.id)}
          onClose={() => {
            if (genBusy) return;
            setGenSellError(null);
            setFocusedGenId(null);
          }}
        />
      )}

      {buffer.claimable && (
        <button
          type="button"
          className="office-fab-claim md:hidden"
          onClick={() => void handleClaim()}
          disabled={claiming}
          aria-label="Собрать весь буфер"
        >
          <span className="px-coin px-coin-sm" aria-hidden />
          {claiming ? "…" : `Собрать ${formatOVKRate(unclaimed)}`}
        </button>
      )}

      {unlockDialog && (
        <RoomUnlockDialog
          room={unlockDialog.room}
          level={playerLevel}
          balance={Number(profile.balance_ovk)}
          gems={Number(profile?.gems ?? 0)}
          room2={room2Unlocked}
          room3={room3Unlocked}
          busy={unlockDialog.busy}
          error={unlockDialog.error}
          onUnlock={(method) => void handleUnlockRoom(unlockDialog.room, method)}
          onClose={() => {
            if (!unlockDialog.busy) setUnlockDialog(null);
          }}
        />
      )}

      {mergeDialog &&
        (() => {
          const main = userMiners.find((um) => um.id === mergeDialog.mainId);
          if (!main) return null;
          const plan = withChosenDonors(getPlanFor(main), mergeDialog.donorIds);
          const preview = buildMergePreview(plan);
          if (!plan.target || !preview) return null;
          return (
            <MergeConfirmDialog
              plan={plan}
              target={plan.target}
              preview={preview}
              parts={Number(systems.parts ?? 0)}
              partsCost={getMergePartsCost(plan.target.id)}
              onToggleDonor={toggleMergeDonor}
              isMerging={merging}
              error={mergeError}
              slotLabel={slotLabelOf}
              onConfirm={() => void handleMergeConfirm()}
              onCancel={() => {
                if (merging) return;
                setMergeError(null);
                setMergeDialog(null);
              }}
            />
          );
        })()}

      {focusedMiner && (
        <MinerInfoCard
          userMiner={focusedMiner}
          status={getMinerStatus(focusedMiner.id, stats.poweredMinerIds)}
          incomeMultiplier={stats.incomeMultiplier}
          totalOvkPerMinute={stats.effectiveOvkPerMinute}
          unclaimed={unclaimed}
          bufferFill={buffer.fill}
          claimExp={claimExp}
          canClaimBuffer={buffer.claimable}
          minerBuffer={minerBuffers[focusedMiner.id]}
          onRelease={() => void handleRelease(focusedMiner)}
          isReleasing={releasingId === focusedMiner.id}
          isClaiming={claiming}
          isMoving={armedId === focusedMiner.id}
          isPending={placement.pendingId === focusedMiner.id || minerBusyId === focusedMiner.id}
          mergePlan={getPlanFor(focusedMiner)}
          swapCandidates={stats.inventoryMiners.filter((m) => m.miner_id !== focusedMiner.miner_id)}
          onClaim={() => void handleClaim()}
          onMerge={() => openMerge(focusedMiner)}
          onSwap={(id) => void handleSwap(focusedMiner, id)}
          onSell={() => void handleSell(focusedMiner)}
          onLevelUp={() => void handleLevelUp(focusedMiner)}
          parts={systems.parts}
          onPartsUpgrade={() => void handlePartsUpgrade(focusedMiner)}
          officeTemp={systems.temp}
          poolMode={systems.poolMode}
          isLevelingUp={levelingId === focusedMiner.id}
          balance={profile.balance_ovk}
          isSelling={sellingId === focusedMiner.id}
          sellError={sellError}
          onMove={() => {
            sfx("click");
            setSelectedMinerSlot(null);
            setArmedId((prev) => (prev === focusedMiner.id ? null : focusedMiner.id));
          }}
          onRemove={() => void handleRemove(focusedMiner)}
          onClose={() => {
            if (sellingId === focusedMiner.id) return;
            setSellError(null);
            setFocusedId(null);
            if (armedId === focusedMiner.id) setArmedId(null);
          }}
        />
      )}

      {drawerOpen && (
        <>
          <div className="inv-drawer-backdrop" onClick={closeDrawer} aria-hidden />
          <aside className="inv-drawer" role="dialog" aria-label="Инвентарь">
            <div className="inv-drawer-head">
              <PixelCrateIcon className="inv-drawer-icon" />
              <div className="inv-drawer-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={invTab === "miners" || selectedMinerSlot !== null}
                  className={cn("inv-chip", (invTab === "miners" || selectedMinerSlot !== null) && "inv-chip-on")}
                  onClick={() => setInvTab("miners")}
                >
                  Майнеры · {stats.inventoryMiners.length}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={invTab === "racks" && selectedMinerSlot === null}
                  className={cn("inv-chip", invTab === "racks" && selectedMinerSlot === null && "inv-chip-on")}
                  onClick={() => {
                    setSelectedMinerSlot(null);
                    setInvTab("racks");
                    openInventory();
                  }}
                >
                  Стойки · {getAllRackRanges(profile).length}
                </button>
              </div>
              <button type="button" className="px-btn px-btn-ghost px-btn-icon ml-auto" onClick={closeDrawer} aria-label="Закрыть инвентарь">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="inv-drawer-body">
              {invTab === "racks" && selectedMinerSlot === null ? (
                <RackInventoryList />
              ) : (
                <>
                  <RoomInventory
                    selectedSlot={selectedMinerSlot}
                    onPlaced={handleMinerPlaced}
                    onCancel={closeDrawer}
                    placement={placement}
                    armedId={armedMiner && armedMiner.slot_index === null ? armedMiner.id : null}
                    onArm={handleArm}
                    onDragStartMiner={handleDragStart}
                    onDragEndMiner={() => setDraggingId(null)}
                  />
                  <div className="osys-grid inv-drawer-scrap">
                    <MinerScrapCard />
                  </div>
                </>
              )}
            </div>
          </aside>
        </>
      )}
    </>
  );
}
