"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { RoomInventory } from "./RoomInventory";
import { RackGrid } from "./RackGrid";
import { RoomDecor } from "./RoomDecor";
import { SceneSlot, type ISlotScene } from "./SceneSlot";
import { MinerInfoCard, type IMinerUpgradeInfo } from "./MinerInfoCard";
import { cn } from "@/lib/utils";
import { formatPower, formatOVKRate } from "@/lib/utils";
import type { UserMiner } from "@/types/game";
import { AlertTriangle, ShoppingBag, ChevronLeft, ChevronRight, Lock, Zap, X, CheckCircle2 } from "lucide-react";
import { FloorGenerator } from "@/components/generators/FloorGenerator";
import { placeMiner, switchRoom, unlockRoom } from "@/actions/miners";
import { mergeMiners } from "@/actions/inventory";
import { MAX_MINER_ID, MERGE_COUNT, MERGE_STEP } from "@/lib/game/merge";
import { getEquippedDecor } from "@/lib/game/decor";
import {
  SHELF_SLOTS,
  SHELF_TIERS,
  SLOTS_PER_TIER,
  getFreeSlots,
  getMinerStatus,
  getUsableSlotCount,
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
  POSTER_OVK_FRAME,
  POSTER_SMALL_FRAME,
  getClockFrame,
  getFloorLampFrame,
  getWorkstationFrame,
} from "@/lib/pixel/office-sprites";

const GEN_SLOTS = 4;
const EMPTY_TARGETS = new Set<number>();
/** Как часто над случайным работающим майнером всплывает доход, мс */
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
    savedBalance,
    claimEarnings,
    refreshMiners,
    refreshProfile,
  } = useGame();
  const { settings } = useSettings();
  const sfx = useSfx();
  const placement = useMinerPlacement();
  /** Пустой слот, выбранный для установки («сначала слот, потом майнер») */
  const [selectedMinerSlot, setSelectedMinerSlot] = useState<number | null>(null);
  /** Майнер, ожидающий выбора слота: из инвентаря (установка) или со сцены (перемещение) */
  const [armedId, setArmedId] = useState<string | null>(null);
  /** Майнер, чья карточка открыта */
  const [focusedId, setFocusedId] = useState<string | null>(null);
  /** Майнер, который сейчас перетаскивают мышью */
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [roomSwitching, setRoomSwitching] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [minerBusyId, setMinerBusyId] = useState<string | null>(null);
  const [unlockingRoom, setUnlockingRoom] = useState<number | null>(null);
  const [animFrame, setAnimFrame] = useState(0);
  const [floatSlot, setFloatSlot] = useState<{ slotIndex: number; key: number; text: string } | null>(null);
  const [blockFloat, setBlockFloat] = useState<{ key: number; text: string } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  /** Элемент сцены — от его размера считается единый масштаб pixel-art */
  const [roomEl, setRoomEl] = useState<HTMLDivElement | null>(null);
  const pxScale = usePixelScale(roomEl, ROOM_ART_W, ROOM_ART_H);
  const statsRef = useRef(stats);

  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  // Найден блок: крупное всплывающее число над стойкой + звук монетки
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

  // Периодически показываем доход отдельного майнера (Floating Text)
  useEffect(() => {
    if (!settings.animations) return;
    const id = setInterval(() => {
      const s = statsRef.current;
      if (!s) return;
      const powered = s.placedMiners.filter((um) => s.poweredMinerIds.has(um.id) && um.miner);
      if (powered.length === 0) return;
      const um = powered[Math.floor(Math.random() * powered.length)];
      const amount = (um.miner!.ovk_per_minute * s.incomeMultiplier * FLOAT_INTERVAL_MS) / 60000;
      setFloatSlot({ slotIndex: um.slot_index as number, key: Date.now(), text: `+${formatOVKRate(amount)}` });
    }, FLOAT_INTERVAL_MS);
    return () => clearInterval(id);
  }, [settings.animations]);

  // Гул кулеров зависит от числа работающих майнеров
  const poweredCount = stats?.poweredMinerIds.size ?? 0;
  useEffect(() => {
    if (settings.sounds) {
      audio.setHum(poweredCount);
    } else {
      audio.stopHum();
    }
  }, [poweredCount, settings.sounds]);

  useEffect(() => () => audio.stopHum(), []);

  // Esc отменяет выбор слота / установку / перемещение
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setSelectedMinerSlot(null);
      setArmedId(null);
      setFocusedId(null);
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
  const canUnlockRoom2 = playerLevel >= 50 && !room2Unlocked;
  const canUnlockRoom3 = playerLevel >= 100 && !room3Unlocked;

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

  async function handleUnlockRoom(roomNum: number) {
    if (unlockingRoom) return;

    setUnlockingRoom(roomNum);
    const result = await unlockRoom(roomNum);
    setUnlockingRoom(null);

    if (result.success && result.newBalance !== undefined) {
      if (roomNum === 2) {
        updateProfile({
          balance_ovk: result.newBalance,
          current_room: roomNum,
          room_2_unlocked: true,
        });
      } else {
        updateProfile({
          balance_ovk: result.newBalance,
          current_room: roomNum,
          room_3_unlocked: true,
        });
      }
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

  const usableSlots = getUsableSlotCount(profile.office_slots);
  const unlockedSlots = Math.min(usableSlots, SHELF_SLOTS);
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

  const equippedDecor = getEquippedDecor(userDecor, decorCatalog);
  const offMiners = stats.usedSlots - stats.poweredMinerIds.size;

  // --- Размещение майнеров -------------------------------------------------
  const freeSlots = getFreeSlots(userMiners, profile.office_slots);
  const activeId = draggingId ?? armedId;
  const armedMiner = activeId ? userMiners.find((um) => um.id === activeId) : undefined;
  // Подсветка свободных зон, пока игрок выбирает, куда поставить майнер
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

  /** Установка из инвентаря или перемещение со сцены — по текущему положению майнера */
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
    // Выбранный майнер мог исчезнуть (слияние, продажа) — сбрасываем режим
    setArmedId(null);
    sfx("click");
    setFocusedId(null);
    setSelectedMinerSlot((prev) => (prev === slot ? null : slot));
  };

  const handleMinerClick = (um: UserMiner) => {
    sfx("click");
    if (armedId === um.id) {
      setArmedId(null);
      return;
    }
    cancelModes();
    setFocusedId((prev) => (prev === um.id ? null : um.id));
  };

  const handleRemove = async (um: UserMiner) => {
    const ok = await placement.remove(um.id);
    if (ok) {
      if (focusedId === um.id) setFocusedId(null);
      if (armedId === um.id) setArmedId(null);
    }
  };

  const unclaimed = Math.max(0, profile.balance_ovk - savedBalance);

  const handleClaim = async () => {
    if (claiming || unclaimed <= 0) return;
    setClaiming(true);
    const amount = unclaimed;
    const ok = await claimEarnings();
    setClaiming(false);
    if (ok) {
      sfx("block");
      placement.notify(true, `Собрано ${formatOVKRate(amount)} OVK`);
    } else {
      sfx("error");
      placement.notify(false, "Не удалось собрать — попробуйте ещё раз");
    }
  };

  const getUpgradeInfo = (um: UserMiner): IMinerUpgradeInfo => {
    const targetId = um.miner_id + MERGE_STEP;
    const target = targetId <= MAX_MINER_ID ? miners.find((m) => m.id === targetId) ?? null : null;
    const have = stats.inventoryMiners.filter((m) => m.miner_id === um.miner_id).length;
    return { target, have, need: MERGE_COUNT - 1 };
  };

  const restoreMiner = async (userMinerId: string, slot: number) => {
    await placeMiner(userMinerId, slot).catch(() => null);
    await refreshMiners();
    await refreshProfile();
  };

  const handleUpgrade = async (um: UserMiner) => {
    const slot = um.slot_index;
    const info = getUpgradeInfo(um);
    if (slot === null || !info.target || info.have < info.need || minerBusyId) return;
    setMinerBusyId(um.id);
    try {
      const removed = await placement.remove(um.id);
      if (!removed) return;
      const result = await mergeMiners(um.miner_id);
      if (!result.success || !result.newUserMinerId) {
        sfx("error");
        placement.notify(false, result.message);
        await restoreMiner(um.id, slot);
        return;
      }
      const placed = await placeMiner(result.newUserMinerId, slot);
      await refreshMiners();
      await refreshProfile();
      sfx("merge");
      placement.notify(
        true,
        placed.success ? `Улучшено: ${info.target.name}` : `${info.target.name} в инвентаре: ${placed.message}`
      );
      setFocusedId(placed.success ? result.newUserMinerId : null);
    } catch (err) {
      console.error("Upgrade error:", err);
      sfx("error");
      placement.notify(false, "Ошибка соединения");
      await refreshMiners();
    } finally {
      setMinerBusyId(null);
    }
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

  const handleArm = (userMinerId: string | null) => {
    setSelectedMinerSlot(null);
    setFocusedId(null);
    setArmedId(userMinerId);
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
    selectedSlot: selectedMinerSlot,
    targetSlots,
    movingId: activeId,
    focusedId,
    pendingId: placement.pendingId,
    landedSlot: settings.animations ? placement.landedSlot : null,
    floatSlot: settings.animations ? floatSlot : null,
    onEmptyClick: handleEmptyClick,
    onMinerClick: handleMinerClick,
    onRemove: handleRemove,
    onDropMiner: handleDrop,
    onDragStartMiner: handleDragStart,
    onDragEndMiner: () => setDraggingId(null),
  };

  const handleMinerPlaced = () => {
    setSelectedMinerSlot(null);
  };

  const powerPercent = stats.availablePowerWatts > 0
    ? Math.min((stats.totalPowerWatts / stats.availablePowerWatts) * 100, 100)
    : 0;

  const tiers = Array.from({ length: SHELF_TIERS }, (_, tierIndex) => {
    const startSlot = tierIndex * SLOTS_PER_TIER;
    const slots = Array.from({ length: SLOTS_PER_TIER }, (_, i) => {
      const slotIndex = startSlot + i;
      const isUnlocked = slotIndex < unlockedSlots;
      return { slotIndex, isUnlocked };
    });
    return { tierIndex, slots };
  });

  const genSlots = Array.from({ length: GEN_SLOTS }, (_, i) => {
    const slotIndex = i + 1;
    const isUnlocked = slotIndex <= unlockedGenSlots;
    const userGen = generatorMap.get(slotIndex);
    const gen = userGen?.generator;
    return { slotIndex, isUnlocked, gen };
  });

  return (
    <>
      <div className="rc-room-wrapper" ref={containerRef}>
        <div
          ref={setRoomEl}
          className={cn("rc-room", armedMiner && "rc-room-targeting")}
          data-frame={animFrame}
          data-wall={equippedDecor.wall?.key}
          data-floor={equippedDecor.floor?.key}
        >
          <div className="rc-wall">
            <div className="rc-wall-grid" />
            <div className="rc-baseboard" />
          </div>

          {/* Атмосфера дата-центра: кабель-канал под потолком */}
          <div className="rc-dc-tray" />
          <div className="rc-dc-drop rc-dc-drop-1" />
          <div className="rc-dc-drop rc-dc-drop-2" />
          <div className="rc-dc-drop rc-dc-drop-3" />
          <div className="rc-dc-drop rc-dc-drop-4" />

          {/* Табло мощности майнинга (OVK/мин) */}
          <div className="rc-dc-board">
            <span className="rc-dc-board-label">OVK/MIN</span>
            <span className={cn("rc-dc-board-value", stats.isPowerDeficit && "rc-dc-board-bad")}>
              {formatOVKRate(stats.effectiveOvkPerMinute)}
            </span>
          </div>

          {/* Охлаждение: настенный кондиционер */}
          <div className={cn("rc-dc-ac", settings.animations && "rc-dc-spin")}>
            <div className="rc-dc-ac-fan">
              <div className="rc-dc-ac-blade" />
            </div>
            <div className="rc-dc-ac-grill">
              <span />
              <span />
              <span />
            </div>
            <div className="rc-dc-ac-led" />
          </div>
          <div className={cn("rc-dc-airflow", settings.animations && "rc-dc-airflow-on")} />

          <div className="rc-window">
            <div className="rc-window-frame-outer" />
            <div className="rc-window-glass">
              <div className="rc-sky" />
              <div className="rc-cloud rc-cloud-1" />
              <div className="rc-cloud rc-cloud-2" />
            </div>
            <div className="rc-window-sill" />
          </div>

          {/* Pixel-art декор стены и рабочая зона: единая пиксельная сетка (pxScale) */}
          {pxScale > 0 && (
            <>
              <PixelSprite className="pxo-poster-ovk" frame={POSTER_OVK_FRAME} scale={pxScale} />
              <PixelSprite className="pxo-clock" frame={getClockFrame(animFrame)} scale={pxScale} />
              <PixelSprite className="pxo-poster-sm" frame={POSTER_SMALL_FRAME} scale={pxScale} />
              <PixelSprite
                className="pxo-lamp"
                frame={getFloorLampFrame(settings.animations)}
                scale={pxScale}
              />
            </>
          )}

          <div className="rc-floor">
            <div
              className="rc-floor-planks"
              style={
                !equippedDecor.floor && pxScale > 0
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

          <div className="rc-shelf">
            <div className="rc-shelf-frame">
              <div className="rc-shelf-post rc-post-l" />
              <div className="rc-shelf-post rc-post-r" />

              <div className="rc-shelf-top">
                <span className="rc-shelf-label">MINERS</span>
                <div className={cn("rc-shelf-led", stats.usedSlots > 0 && "rc-led-on")} />
              </div>

              <div className="rc-shelf-tiers">
                {tiers.map(({ tierIndex, slots }) => (
                  <div key={tierIndex} className="rc-tier">
                    <div className="rc-tier-board" />
                    <div className="rc-tier-slots">
                      {slots.map(({ slotIndex, isUnlocked }) => (
                        <div key={slotIndex} className="rc-tier-slot">
                          <SceneSlot scene={scene} slotIndex={slotIndex} isLocked={!isUnlocked} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rc-shelf-base" />
            </div>
            <div className="rc-shelf-count">{stats.usedSlots}/{usableSlots}</div>
            {blockFloat && settings.animations && (
              <span key={blockFloat.key} className="ovk-float ovk-float-block">
                {blockFloat.text}
              </span>
            )}
          </div>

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
              {genSlots.map(({ slotIndex, isUnlocked, gen }) => (
                <div key={slotIndex} className="rc-gen-unit">
                  <FloorGenerator
                    slotIndex={slotIndex}
                    generator={gen}
                    isUnlocked={isUnlocked}
                    animFrame={animFrame}
                    animate={settings.animations}
                  />
                  <div className="rc-gen-shadow" />
                </div>
              ))}
            </div>
          </div>

          {stats.isPowerDeficit && (
            <div className="rc-warning">
              <AlertTriangle className="w-3 h-3" />
              <span>{offMiners} OFF · NO PWR</span>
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
                const canUnlock = (roomNum === 2 && canUnlockRoom2) || (roomNum === 3 && canUnlockRoom3);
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
                      if (canUnlock) {
                        handleUnlockRoom(roomNum);
                      } else if (!isLocked) {
                        handleSwitchRoom(roomNum);
                      }
                    }}
                    disabled={roomSwitching || unlockingRoom === roomNum}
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

          <div className="rc-room-label">Room {currentRoom}</div>

          {/* Режим установки/перемещения: подсказка поверх сцены */}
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

      {focusedMiner && (
        <MinerInfoCard
          userMiner={focusedMiner}
          status={getMinerStatus(focusedMiner.id, stats.poweredMinerIds)}
          incomeMultiplier={stats.incomeMultiplier}
          totalOvkPerMinute={stats.effectiveOvkPerMinute}
          unclaimed={unclaimed}
          isClaiming={claiming}
          isMoving={armedId === focusedMiner.id}
          isPending={placement.pendingId === focusedMiner.id || minerBusyId === focusedMiner.id}
          upgrade={getUpgradeInfo(focusedMiner)}
          swapCandidates={stats.inventoryMiners.filter((m) => m.miner_id !== focusedMiner.miner_id)}
          onClaim={() => void handleClaim()}
          onUpgrade={() => void handleUpgrade(focusedMiner)}
          onSwap={(id) => void handleSwap(focusedMiner, id)}
          onMove={() => {
            sfx("click");
            setSelectedMinerSlot(null);
            setArmedId((prev) => (prev === focusedMiner.id ? null : focusedMiner.id));
          }}
          onRemove={() => void handleRemove(focusedMiner)}
          onClose={() => {
            setFocusedId(null);
            if (armedId === focusedMiner.id) setArmedId(null);
          }}
        />
      )}

      <RackGrid firstSlot={SHELF_SLOTS} totalSlots={usableSlots} scene={scene} />

      <RoomInventory
        selectedSlot={selectedMinerSlot}
        onPlaced={handleMinerPlaced}
        onCancel={() => setSelectedMinerSlot(null)}
        placement={placement}
        armedId={armedMiner && armedMiner.slot_index === null ? armedMiner.id : null}
        onArm={handleArm}
        onDragStartMiner={handleDragStart}
        onDragEndMiner={() => setDraggingId(null)}
      />
    </>
  );
}
