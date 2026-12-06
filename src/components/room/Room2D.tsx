"use client";

import { useState } from "react";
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
const GEN_TIERS = 2;
const GEN_SLOTS_PER_TIER = 2;

export function Room2D() {
  const { profile, stats, generators, userGenerators, isLoading, error, updateProfile } = useGame();
  const { settings } = useSettings();
  const [selectedMinerSlot, setSelectedMinerSlot] = useState<number | null>(null);
  const [roomSwitching, setRoomSwitching] = useState(false);
  const [unlockingRoom, setUnlockingRoom] = useState<number | null>(null);

  const currentRoom = profile?.current_room || 1;
  const playerLevel = profile?.player_level || 1;
  const room2Unlocked = profile?.room_2_unlocked || false;
  const room3Unlocked = profile?.room_3_unlocked || false;

  const canAccessRoom2 = room2Unlocked;
  const canAccessRoom3 = room3Unlocked;
  const canUnlockRoom2 = playerLevel >= 50 && !room2Unlocked;
  const canUnlockRoom3 = playerLevel >= 100 && !room3Unlocked;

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
      <div className="pxl-room-wrapper">
        <div className="pxl-room pxl-loading">
          <div className="pxl-loader" />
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

  const genTiers = Array.from({ length: GEN_TIERS }, (_, tierIndex) => {
    const startSlot = tierIndex * GEN_SLOTS_PER_TIER + 1;
    const slots = Array.from({ length: GEN_SLOTS_PER_TIER }, (_, i) => {
      const slotIndex = startSlot + i;
      const isUnlocked = slotIndex <= unlockedGenSlots;
      const userGen = generatorMap.get(slotIndex);
      const gen = userGen?.generator;
      return { slotIndex, isUnlocked, gen };
    });
    return { tierIndex, slots };
  });

  return (
    <>
      <div className="pxl-room-wrapper">
        <div className="pxl-room">
          <div className="pxl-wall">
            <div className="pxl-brick-row pxl-brick-row-1" />
            <div className="pxl-brick-row pxl-brick-row-2" />
            <div className="pxl-brick-row pxl-brick-row-3" />

            <div className="pxl-window">
              <div className="pxl-window-frame" />
              <div className="pxl-window-glass">
                <div className="pxl-sky">
                  <div className="pxl-cloud pxl-cloud-1" />
                  <div className="pxl-cloud pxl-cloud-2" />
                  <div className="pxl-cloud pxl-cloud-3" />
                  <div className="pxl-sun" />
                </div>
              </div>
              <div className="pxl-blinds">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="pxl-blind" />
                ))}
              </div>
              <div className="pxl-sill" />
            </div>

            <div className="pxl-poster-ovk">
              <div className="pxl-poster-border">
                <span className="pxl-poster-txt">OVK</span>
                <div className="pxl-poster-coin" />
              </div>
            </div>

            <div className="pxl-clock">
              <div className="pxl-clock-face">
                <div className="pxl-clock-dot" />
                <div className="pxl-clock-h" />
                <div className="pxl-clock-m" />
              </div>
            </div>

            <div className="pxl-gen-shelf">
              <div className="pxl-gen-shelf-frame">
                <div className="pxl-gen-shelf-post pxl-gen-shelf-post-l" />
                <div className="pxl-gen-shelf-post pxl-gen-shelf-post-r" />

                <div className="pxl-gen-shelf-top">
                  <Zap className="w-2 h-2 md:w-3 md:h-3 text-yellow-400" />
                  <div className="pxl-gen-shelf-label">POWER</div>
                  <div className={cn(
                    "pxl-gen-shelf-led",
                    stats.availablePowerWatts > 0 ? "pxl-led-active" : ""
                  )} />
                </div>

                <div className="pxl-gen-shelf-tiers">
                  {genTiers.map(({ tierIndex, slots }) => (
                    <div key={tierIndex} className="pxl-gen-tier">
                      <div className="pxl-gen-tier-board" />
                      <div className="pxl-gen-tier-slots">
                        {slots.map(({ slotIndex, isUnlocked, gen }) => (
                          <div
                            key={slotIndex}
                            className={cn(
                              "pxl-gen-tier-slot",
                              !isUnlocked && "pxl-gen-slot-locked",
                              gen && "pxl-gen-slot-active"
                            )}
                          >
                            {gen ? (
                              <GeneratorVisual
                                generatorId={gen.id}
                                tier={gen.tier}
                                iconKey={gen.icon_key}
                                isActive={true}
                                size="sm"
                              />
                            ) : isUnlocked ? (
                              <div className="pxl-gen-slot-empty">
                                <span>+</span>
                              </div>
                            ) : (
                              <Lock className="w-2 h-2 text-gray-600" />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pxl-gen-shelf-base">
                  <div className="pxl-gen-shelf-meter">
                    <div
                      className={cn(
                        "pxl-gen-meter-fill",
                        stats.isPowerDeficit ? "bg-red-500" : powerPercent > 80 ? "bg-yellow-500" : "bg-green-500"
                      )}
                      style={{ width: `${powerPercent}%` }}
                    />
                  </div>
                  <div className={cn(
                    "pxl-gen-shelf-status",
                    stats.isPowerDeficit ? "text-red-400" : "text-green-400"
                  )}>
                    {formatPower(stats.totalPowerWatts)}/{formatPower(stats.availablePowerWatts)}
                  </div>
                </div>

                <Link
                  href="/shop"
                  className="pxl-gen-shelf-link"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ShoppingBag className="w-2 h-2" />
                </Link>
              </div>
            </div>

            <div className="pxl-lamp">
              <div className="pxl-lamp-shade" />
              <div className="pxl-lamp-light" />
            </div>
          </div>

          <div className="pxl-floor">
            <div className="pxl-floor-pattern" />
          </div>

          <div className="pxl-workstation">
            <div className="pxl-desk">
              <div className="pxl-desk-surface" />
              <div className="pxl-desk-front">
                <div className="pxl-desk-drawer">
                  <div className="pxl-desk-handle" />
                </div>
                <div className="pxl-desk-drawer">
                  <div className="pxl-desk-handle" />
                </div>
              </div>
              <div className="pxl-desk-leg pxl-desk-leg-l" />
              <div className="pxl-desk-leg pxl-desk-leg-r" />
            </div>

            <div className="pxl-pc-setup">
              <div className="pxl-monitor">
                <div className="pxl-monitor-bezel">
                  <div className="pxl-monitor-screen">
                    <div className="pxl-screen-content">
                      <div className="pxl-screen-header">
                        <div className="pxl-screen-dot pxl-dot-red" />
                        <div className="pxl-screen-dot pxl-dot-yellow" />
                        <div className="pxl-screen-dot pxl-dot-green" />
                      </div>
                      <div className="pxl-screen-line pxl-line-1" />
                      <div className="pxl-screen-line pxl-line-2" />
                      <div className="pxl-screen-line pxl-line-3" />
                      <div className="pxl-screen-cursor" />
                    </div>
                    <div className="pxl-screen-scanlines" />
                  </div>
                  <div className="pxl-monitor-logo" />
                </div>
                <div className="pxl-monitor-neck" />
                <div className="pxl-monitor-base" />
              </div>

              <div className="pxl-tower">
                <div className="pxl-tower-front">
                  <div className="pxl-tower-bay">
                    <div className="pxl-tower-drive" />
                  </div>
                  <div className="pxl-tower-bay">
                    <div className="pxl-tower-vent" />
                  </div>
                  <div className="pxl-tower-panel">
                    <div className="pxl-tower-btn" />
                    <div className="pxl-tower-led pxl-led-power" />
                    <div className="pxl-tower-led pxl-led-hdd" />
                  </div>
                </div>
              </div>

              <div className="pxl-keyboard">
                <div className="pxl-kb-row">
                  {[...Array(10)].map((_, i) => (
                    <div key={i} className="pxl-key" />
                  ))}
                </div>
                <div className="pxl-kb-row">
                  {[...Array(9)].map((_, i) => (
                    <div key={i} className="pxl-key" />
                  ))}
                </div>
                <div className="pxl-kb-row">
                  <div className="pxl-key pxl-key-space" />
                </div>
              </div>

              <div className="pxl-mouse">
                <div className="pxl-mouse-btn" />
                <div className="pxl-mouse-wheel" />
              </div>

              <div className="pxl-mug">
                <div className="pxl-mug-body" />
                <div className="pxl-mug-handle" />
                <div className="pxl-mug-steam">
                  <div className="pxl-steam-1" />
                  <div className="pxl-steam-2" />
                  <div className="pxl-steam-3" />
                </div>
              </div>
            </div>

            <div className="pxl-chair">
              <div className="pxl-chair-back" />
              <div className="pxl-chair-seat" />
              <div className="pxl-chair-base">
                <div className="pxl-chair-pole" />
                <div className="pxl-chair-wheels">
                  <div className="pxl-wheel" />
                  <div className="pxl-wheel" />
                  <div className="pxl-wheel" />
                </div>
              </div>
            </div>

            <div className="pxl-player">
              <div className="pxl-player-hair" />
              <div className="pxl-player-head">
                <div className="pxl-player-eye pxl-eye-l" />
                <div className="pxl-player-eye pxl-eye-r" />
              </div>
              <div className="pxl-player-body">
                <div className="pxl-player-shirt" />
              </div>
              <div className="pxl-player-arm pxl-arm-l" />
              <div className="pxl-player-arm pxl-arm-r" />
            </div>
          </div>

          <div className="pxl-plant">
            <div className="pxl-pot">
              <div className="pxl-pot-rim" />
              <div className="pxl-pot-body" />
            </div>
            <div className="pxl-plant-stem" />
            <div className="pxl-leaf pxl-leaf-1" />
            <div className="pxl-leaf pxl-leaf-2" />
            <div className="pxl-leaf pxl-leaf-3" />
          </div>

          <div className="pxl-shelf-3t">
            <div className="pxl-shelf-3t-frame">
              <div className="pxl-shelf-3t-post pxl-shelf-3t-post-l" />
              <div className="pxl-shelf-3t-post pxl-shelf-3t-post-r" />

              <div className="pxl-shelf-3t-top">
                <div className="pxl-shelf-3t-label">MINERS</div>
                <div className={cn(
                  "pxl-shelf-3t-led",
                  stats.usedSlots > 0 ? "pxl-led-active" : ""
                )} />
              </div>

              <div className="pxl-shelf-3t-tiers">
                {tiers.map(({ tierIndex, slots }) => (
                  <div key={tierIndex} className="pxl-tier">
                    <div className="pxl-tier-board">
                      <div className="pxl-tier-edge" />
                    </div>
                    <div className="pxl-tier-slots">
                      {slots.map(({ slotIndex, isUnlocked, userMiner }) => (
                        <div
                          key={slotIndex}
                          className="pxl-tier-slot"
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

              <div className="pxl-shelf-3t-base">
                <div className="pxl-shelf-3t-feet">
                  <div className="pxl-shelf-3t-foot" />
                  <div className="pxl-shelf-3t-foot" />
                </div>
              </div>
            </div>

            <div className="pxl-shelf-3t-count">{stats.usedSlots}/{unlockedSlots}</div>
          </div>

          {stats.isPowerDeficit && (
            <div className="pxl-warning">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              <div className="pxl-warning-text">
                <span>POWER DEFICIT</span>
                <span className="text-[9px]">-50%</span>
              </div>
            </div>
          )}

          {settings.showGrid && <div className="pxl-room-grid" />}

          <div className="pxl-room-nav">
            <button
              className={cn(
                "pxl-room-nav-btn pxl-room-nav-left",
                currentRoom === 1 && "pxl-room-nav-disabled"
              )}
              onClick={(e) => {
                e.stopPropagation();
                if (currentRoom > 1) handleSwitchRoom(currentRoom - 1);
              }}
              disabled={currentRoom === 1 || roomSwitching}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="pxl-room-indicators">
              {[1, 2, 3].map((roomNum) => {
                const isLocked = (roomNum === 2 && !canAccessRoom2) || (roomNum === 3 && !canAccessRoom3);
                const canUnlock = (roomNum === 2 && canUnlockRoom2) || (roomNum === 3 && canUnlockRoom3);
                const isCurrent = roomNum === currentRoom;
                const requiredLevel = roomNum === 2 ? 50 : roomNum === 3 ? 100 : 0;
                const unlockCost = roomNum === 2 ? 50000 : roomNum === 3 ? 500000 : 0;

                return (
                  <button
                    key={roomNum}
                    className={cn(
                      "pxl-room-indicator",
                      isCurrent && "pxl-room-indicator-active",
                      isLocked && "pxl-room-indicator-locked"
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
                    title={isLocked ? `Lv ${requiredLevel} | ${unlockCost.toLocaleString()} OVK` : `Room ${roomNum}`}
                  >
                    {isLocked ? (
                      <Lock className="w-3 h-3" />
                    ) : (
                      <span>{roomNum}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              className={cn(
                "pxl-room-nav-btn pxl-room-nav-right",
                (currentRoom === 3 || (currentRoom === 1 && !canAccessRoom2) || (currentRoom === 2 && !canAccessRoom3)) && "pxl-room-nav-disabled"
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
              disabled={currentRoom === 3 || roomSwitching || (currentRoom === 1 && !canAccessRoom2) || (currentRoom === 2 && !canAccessRoom3)}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="pxl-room-label">
            Room {currentRoom}
          </div>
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
