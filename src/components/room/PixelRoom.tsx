"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { MinerSlot2D } from "./MinerSlot2D";
import { RoomInventory } from "./RoomInventory";
import { RackGrid } from "./RackGrid";
import { RoomDecor } from "./RoomDecor";
import { cn } from "@/lib/utils";
import { formatPower, formatOVKRate } from "@/lib/utils";
import { AlertTriangle, ShoppingBag, ChevronLeft, ChevronRight, Lock, Zap } from "lucide-react";
import { FloorGenerator } from "@/components/generators/FloorGenerator";
import { switchRoom, unlockRoom } from "@/actions/miners";
import { getEquippedDecor } from "@/lib/game/decor";
import { useBlockTimer, BLOCK_SECONDS } from "@/hooks/useBlockTimer";
import { useSfx } from "@/hooks/useSfx";
import { audio } from "@/lib/audio/sfx";

const TIERS = 3;
const SLOTS_PER_TIER = 2;
const TOTAL_SHELF_SLOTS = TIERS * SLOTS_PER_TIER;
const GEN_SLOTS = 4;
/** Как часто над случайным работающим майнером всплывает доход, мс */
const FLOAT_INTERVAL_MS = 5000;

export function PixelRoom() {
  const { profile, stats, generators, userGenerators, isLoading, error, updateProfile, userDecor, decorCatalog } = useGame();
  const { settings } = useSettings();
  const sfx = useSfx();
  const [selectedMinerSlot, setSelectedMinerSlot] = useState<number | null>(null);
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

  const unlockedSlots = Math.min(profile.office_slots, TOTAL_SHELF_SLOTS);
  const slotMiners = new Map(
    stats.placedMiners
      .filter((um) => um.slot_index !== null)
      .map((um) => [um.slot_index, um])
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

  const handleMinerSlotClick = (index: number) => {
    sfx("click");
    setSelectedMinerSlot(index);
  };

  const equippedDecor = getEquippedDecor(userDecor, decorCatalog);
  const offMiners = stats.usedSlots - stats.poweredMinerIds.size;

  const handleMinerPlaced = () => {
    setSelectedMinerSlot(null);
  };

  const powerPercent = stats.availablePowerWatts > 0
    ? Math.min((stats.totalPowerWatts / stats.availablePowerWatts) * 100, 100)
    : 0;

  const tiers = Array.from({ length: TIERS }, (_, tierIndex) => {
    const startSlot = tierIndex * SLOTS_PER_TIER;
    const slots = Array.from({ length: SLOTS_PER_TIER }, (_, i) => {
      const slotIndex = startSlot + i;
      const isUnlocked = slotIndex < unlockedSlots;
      const userMiner = slotMiners.get(slotIndex);
      return { slotIndex, isUnlocked, userMiner };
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
          className="rc-room"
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
                      {slots.map(({ slotIndex, isUnlocked, userMiner }) => (
                        <div
                          key={slotIndex}
                          className="rc-tier-slot"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isUnlocked) {
                              handleMinerSlotClick(slotIndex);
                            }
                          }}
                        >
                          <MinerSlot2D
                            slotIndex={slotIndex}
                            userMiner={userMiner}
                            isSelected={selectedMinerSlot === slotIndex}
                            isLocked={!isUnlocked}
                            onPlaceClick={handleMinerSlotClick}
                            isPowerDeficit={userMiner ? !stats.poweredMinerIds.has(userMiner.id) : false}
                          />
                          {floatSlot?.slotIndex === slotIndex && (
                            <span key={floatSlot.key} className="ovk-float">
                              {floatSlot.text}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rc-shelf-base" />
            </div>
            <div className="rc-shelf-count">{stats.usedSlots}/{profile.office_slots}</div>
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
        </div>
      </div>

      <RackGrid
        firstSlot={TOTAL_SHELF_SLOTS}
        totalSlots={profile.office_slots}
        slotMiners={slotMiners}
        poweredIds={stats.poweredMinerIds}
        selectedSlot={selectedMinerSlot}
        onSlotClick={handleMinerSlotClick}
        floatSlot={settings.animations ? floatSlot : null}
      />

      <RoomInventory
        selectedSlot={selectedMinerSlot}
        onPlaced={handleMinerPlaced}
        onCancel={() => setSelectedMinerSlot(null)}
      />
    </>
  );
}
