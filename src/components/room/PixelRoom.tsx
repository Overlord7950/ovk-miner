"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { RoomInventory } from "./RoomInventory";
import { RackGrid } from "./RackGrid";
import { RoomDecor } from "./RoomDecor";
import { SceneSlot, type ISlotScene } from "./SceneSlot";
import { MinerInfoCard } from "./MinerInfoCard";
import { cn } from "@/lib/utils";
import { formatPower, formatOVKRate } from "@/lib/utils";
import type { UserMiner } from "@/types/game";
import { AlertTriangle, ShoppingBag, ChevronLeft, ChevronRight, Lock, Zap, X, CheckCircle2 } from "lucide-react";
import { FloorGenerator } from "@/components/generators/FloorGenerator";
import { switchRoom, unlockRoom } from "@/actions/miners";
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

const GEN_SLOTS = 4;
const EMPTY_TARGETS = new Set<number>();
/** Как часто над случайным работающим майнером всплывает доход, мс */
const FLOAT_INTERVAL_MS = 5000;

export function PixelRoom() {
  const { profile, stats, generators, userGenerators, userMiners, isLoading, error, updateProfile, userDecor, decorCatalog } = useGame();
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
  const [unlockingRoom, setUnlockingRoom] = useState<number | null>(null);
  const [animFrame, setAnimFrame] = useState(0);
  const [floatSlot, setFloatSlot] = useState<{ slotIndex: number; key: number; text: string } | null>(null);
  const [blockFloat, setBlockFloat] = useState<{ key: number; text: string } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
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

          <div className="rc-poster-ovk">
            <span>OVK</span>
            <div className="rc-poster-coin" />
          </div>

          <div className="rc-clock">
            <div className="rc-clock-face">
              <div className="rc-clock-h" style={{ transform: `rotate(${60 + animFrame * 2}deg)` }} />
              <div className="rc-clock-m" style={{ transform: `rotate(${animFrame * 90}deg)` }} />
              <div className="rc-clock-center" />
            </div>
          </div>

          <div className="rc-poster-sm rc-poster-1">
            <div className="rc-poster-art" />
          </div>

          <div className="rc-lamp">
            <div className="rc-lamp-shade" />
            <div className="rc-lamp-pole" />
            <div className="rc-lamp-base" />
            <div className="rc-lamp-glow" data-on={settings.animations ? "1" : "0"} />
          </div>

          <div className="rc-floor">
            <div className="rc-floor-planks" />
          </div>

          <RoomDecor equipped={equippedDecor} animate={settings.animations} />

          <div className="rc-workstation">
            <div className="rc-desk">
              <div className="rc-desk-top" />
              <div className="rc-desk-panel">
                <div className="rc-desk-drawer" />
                <div className="rc-desk-drawer" />
              </div>
            </div>

            <div className="rc-pc">
              <div className="rc-monitor">
                <div className="rc-monitor-frame">
                  <div className="rc-screen">
                    <div className="rc-screen-header">
                      <span className="rc-led-r" />
                      <span className="rc-led-y" />
                      <span className="rc-led-g" />
                    </div>
                    <div className="rc-screen-code">
                      <div className="rc-code-line" data-w={animFrame % 2 === 0 ? "70" : "90"} />
                      <div className="rc-code-line" data-w={animFrame % 2 === 0 ? "50" : "60"} />
                      <div className="rc-code-line" data-w={animFrame % 2 === 0 ? "80" : "40"} />
                    </div>
                    <div className="rc-screen-cursor" data-blink={animFrame % 2} />
                    <div className="rc-scanlines" />
                  </div>
                </div>
                <div className="rc-monitor-stand" />
                <div className="rc-monitor-foot" />
              </div>

              <div className="rc-tower">
                <div className="rc-tower-top" />
                <div className="rc-tower-body">
                  <div className="rc-tower-bay" />
                  <div className="rc-tower-vents" />
                  <div className="rc-tower-leds">
                    <div className="rc-led-pwr" />
                    <div className="rc-led-hdd" data-blink={animFrame % 2} />
                  </div>
                </div>
              </div>

              <div className="rc-keyboard" />
              <div className="rc-mouse" />
            </div>

            <div className="rc-mug">
              <div className="rc-mug-body" />
              <div className="rc-mug-handle" />
              {settings.animations && (
                <div className="rc-steam">
                  <div className="rc-steam-p" data-frame={animFrame} />
                  <div className="rc-steam-p" data-frame={(animFrame + 2) % 4} />
                </div>
              )}
            </div>
          </div>

          <div className="rc-chair">
            <div className="rc-chair-back" />
            <div className="rc-chair-seat" />
            <div className="rc-chair-pole" />
            <div className="rc-chair-base">
              <div className="rc-wheel" />
              <div className="rc-wheel" />
              <div className="rc-wheel" />
            </div>
          </div>

          <div className="rc-player">
            <div className="rc-player-hair" />
            <div className="rc-player-head">
              <div className="rc-eye rc-eye-l" />
              <div className="rc-eye rc-eye-r" />
            </div>
            <div className="rc-player-body" />
            <div className="rc-player-arm rc-arm-l" />
            <div className="rc-player-arm rc-arm-r" />
          </div>

          <div className="rc-box rc-box-1" />
          <div className="rc-box rc-box-2" />
          <div className="rc-box rc-box-3" />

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

          <div className="rc-plant">
            <div className="rc-pot" />
            <div className="rc-stem" />
            <div className="rc-leaf rc-leaf-1" />
            <div className="rc-leaf rc-leaf-2" />
            <div className="rc-leaf rc-leaf-3" />
          </div>

          {/* Силовой кабель: генераторы → стойка майнеров */}
          <div
            className="rc-dc-floor-cable"
            data-live={settings.animations && stats.usedSlots > 0 ? "1" : "0"}
            data-deficit={stats.isPowerDeficit ? "1" : "0"}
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
          isMoving={armedId === focusedMiner.id}
          isPending={placement.pendingId === focusedMiner.id}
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
