"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { MinerSlot2D } from "./MinerSlot2D";
import { RoomInventory } from "./RoomInventory";
import { cn } from "@/lib/utils";
import { formatPower } from "@/lib/utils";
import { AlertTriangle, ShoppingBag, ChevronLeft, ChevronRight, Lock, Zap } from "lucide-react";
import { GeneratorVisual } from "@/components/generators/GeneratorVisual";
import { switchRoom, unlockRoom } from "@/actions/miners";

const TIERS = 3;
const SLOTS_PER_TIER = 2;
const TOTAL_SHELF_SLOTS = TIERS * SLOTS_PER_TIER;
const GEN_SLOTS = 4;

export function PixelRoom() {
  const { profile, stats, generators, userGenerators, isLoading, error, updateProfile } = useGame();
  const { settings } = useSettings();
  const [selectedMinerSlot, setSelectedMinerSlot] = useState<number | null>(null);
  const [roomSwitching, setRoomSwitching] = useState(false);
  const [unlockingRoom, setUnlockingRoom] = useState<number | null>(null);
  const [animFrame, setAnimFrame] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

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
    setSelectedMinerSlot(index);
  };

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
        <div className="rc-room" data-frame={animFrame}>
          <div className="rc-wall">
            <div className="rc-wall-texture" />
            <div className="rc-baseboard" />
            <div className="rc-crack rc-crack-1" />
            <div className="rc-crack rc-crack-2" />
          </div>

          <div className="rc-window">
            <div className="rc-window-frame" />
            <div className="rc-window-glass">
              <div className="rc-window-sky" />
            </div>
            <div className="rc-window-sill" />
          </div>

          <div className="rc-clock">
            <div className="rc-clock-face">
              <div className="rc-clock-hand rc-clock-h" />
              <div className="rc-clock-hand rc-clock-m" />
            </div>
          </div>

          <div className="rc-poster">
            <div className="rc-poster-content">OVK</div>
          </div>

          <div className="rc-floor">
            <div className="rc-floor-boards" />
          </div>

          <div className="rc-workstation">
            <div className="rc-desk">
              <div className="rc-desk-top" />
              <div className="rc-desk-front">
                <div className="rc-drawer">
                  <div className="rc-handle" />
                </div>
                <div className="rc-drawer">
                  <div className="rc-handle" />
                </div>
              </div>
              <div className="rc-desk-leg rc-leg-l" />
              <div className="rc-desk-leg rc-leg-r" />
            </div>

            <div className="rc-pc-setup">
              <div className="rc-monitor">
                <div className="rc-monitor-bezel">
                  <div className="rc-screen">
                    <div className="rc-screen-dots">
                      <span className="rc-dot rc-dot-r" />
                      <span className="rc-dot rc-dot-y" />
                      <span className="rc-dot rc-dot-g" />
                    </div>
                    <div className="rc-screen-lines">
                      <div className="rc-line" data-anim={animFrame % 2} />
                      <div className="rc-line" data-anim={(animFrame + 1) % 2} />
                      <div className="rc-line" data-anim={animFrame % 2} />
                    </div>
                    <div className="rc-cursor" data-blink={animFrame % 2} />
                    <div className="rc-scanlines" />
                  </div>
                  <div className="rc-monitor-brand" />
                </div>
                <div className="rc-monitor-stand" />
                <div className="rc-monitor-base" />
              </div>

              <div className="rc-tower">
                <div className="rc-tower-bay" />
                <div className="rc-tower-vent" />
                <div className="rc-tower-panel">
                  <div className="rc-tower-btn" />
                  <div className="rc-tower-led rc-led-pwr" />
                  <div className="rc-tower-led rc-led-hdd" data-blink={animFrame % 2} />
                </div>
              </div>

              <div className="rc-keyboard">
                <div className="rc-kb-row">
                  {[...Array(10)].map((_, i) => <div key={i} className="rc-key" />)}
                </div>
                <div className="rc-kb-row">
                  {[...Array(9)].map((_, i) => <div key={i} className="rc-key" />)}
                </div>
                <div className="rc-kb-row">
                  <div className="rc-key rc-key-space" />
                </div>
              </div>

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

          <div className="rc-player" data-frame={settings.animations ? animFrame : 0}>
            <div className="rc-player-hair" />
            <div className="rc-player-head">
              <div className="rc-player-eye rc-eye-l" />
              <div className="rc-player-eye rc-eye-r" />
            </div>
            <div className="rc-player-body" />
            <div className="rc-player-arm rc-arm-l" />
            <div className="rc-player-arm rc-arm-r" />
          </div>

          <div className="rc-floor-gens">
            <div className="rc-gens-header">
              <Zap className="w-3 h-3 text-yellow-400" />
              <span className="rc-gens-label">PWR</span>
              <span className={cn(
                "rc-gens-status",
                stats.isPowerDeficit ? "text-red-400" : "text-green-400"
              )}>
                {formatPower(stats.totalPowerWatts)}/{formatPower(stats.availablePowerWatts)}
              </span>
              <Link href="/shop" className="rc-gens-shop" onClick={(e) => e.stopPropagation()}>
                <ShoppingBag className="w-3 h-3" />
              </Link>
            </div>
            <div className="rc-gens-meter">
              <div
                className={cn(
                  "rc-gens-fill",
                  stats.isPowerDeficit ? "rc-fill-red" : powerPercent > 80 ? "rc-fill-yellow" : "rc-fill-green"
                )}
                style={{ width: `${powerPercent}%` }}
              />
            </div>
            <div className="rc-gens-slots">
              {genSlots.map(({ slotIndex, isUnlocked, gen }) => (
                <div
                  key={slotIndex}
                  className={cn(
                    "rc-gen-slot",
                    !isUnlocked && "rc-gen-locked",
                    gen && "rc-gen-active"
                  )}
                >
                  {gen ? (
                    <GeneratorVisual
                      generatorId={gen.id}
                      tier={gen.tier}
                      iconKey={gen.icon_key}
                      isActive={true}
                      size="md"
                    />
                  ) : isUnlocked ? (
                    <Link href="/shop" className="rc-gen-empty">
                      <span>+</span>
                    </Link>
                  ) : (
                    <div className="rc-gen-lock">
                      <Lock className="w-4 h-4" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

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
                            isPowerDeficit={stats.isPowerDeficit}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="rc-shelf-base">
                <div className="rc-shelf-foot" />
                <div className="rc-shelf-foot" />
              </div>
            </div>

            <div className="rc-shelf-count">{stats.usedSlots}/{unlockedSlots}</div>
          </div>

          <div className="rc-box rc-box-1" />
          <div className="rc-box rc-box-2" />

          {stats.isPowerDeficit && (
            <div className="rc-warning">
              <AlertTriangle className="w-3 h-3" />
              <span>POWER -50%</span>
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

      <RoomInventory
        selectedSlot={selectedMinerSlot}
        onPlaced={handleMinerPlaced}
        onCancel={() => setSelectedMinerSlot(null)}
      />
    </>
  );
}
