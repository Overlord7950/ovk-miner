"use client";

import { useState, useRef, useMemo } from "react";
import Link from "next/link";
import { useGame } from "@/context/GameContext";
import { useSettings } from "@/context/SettingsContext";
import { MinerSlot2D } from "./MinerSlot2D";
import { RoomInventory } from "./RoomInventory";
import { PixelCharacter } from "./PixelCharacter";
import { useCharacterMovement } from "@/hooks/useCharacterMovement";
import { cn } from "@/lib/utils";
import { formatPower } from "@/lib/utils";
import { AlertTriangle, ShoppingBag, ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { GeneratorVisual } from "@/components/generators/GeneratorVisual";
import { switchRoom, unlockRoom } from "@/actions/miners";

const TIERS = 3;
const SLOTS_PER_TIER = 2;
const TOTAL_SHELF_SLOTS = TIERS * SLOTS_PER_TIER;

export function Room2D() {
  const { profile, stats, generators, userGenerators, isLoading, error, updateProfile } = useGame();
  const { settings } = useSettings();
  const [selectedMinerSlot, setSelectedMinerSlot] = useState<number | null>(null);
  const [roomSwitching, setRoomSwitching] = useState(false);
  const [unlockingRoom, setUnlockingRoom] = useState<number | null>(null);
  const roomRef = useRef<HTMLDivElement | null>(null);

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

  const obstacles = useMemo(() => [
    { x: 0, y: 50, width: 25, height: 50 },
    { x: 75, y: 50, width: 25, height: 50 },
    { x: 38, y: 52, width: 24, height: 48 },
  ], []);

  const { position, direction, isWalking, walkFrame, handleClick } = useCharacterMovement(
    roomRef,
    obstacles
  );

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

  return (
    <>
      <div className="pxl-room-wrapper">
        <div
          ref={roomRef}
          className="pxl-room"
          onClick={handleClick}
        >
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

            <div className="pxl-ac">
              <div className="pxl-ac-vents" />
              <div className="pxl-ac-led" />
            </div>
          </div>

          <div className="pxl-floor">
            <div className="pxl-floor-pattern" />
          </div>

          <div className="pxl-desk-area">
            <div className="pxl-desk">
              <div className="pxl-desk-top" />
              <div className="pxl-desk-body" />
              <div className="pxl-desk-legs" />
            </div>
            <div className="pxl-monitor">
              <div className="pxl-monitor-screen">
                <div className="pxl-screen-glow" />
              </div>
              <div className="pxl-monitor-stand" />
            </div>
            <div className="pxl-chair" />
            <div className="pxl-plant">
              <div className="pxl-pot" />
              <div className="pxl-leaves" />
            </div>
          </div>

          <div className="pxl-power-station">
            <div className="pxl-station-frame">
              <div className="pxl-station-top">
                <span className="pxl-station-label">POWER</span>
                <div className={cn(
                  "pxl-station-status",
                  stats.isPowerDeficit ? "pxl-status-red" : "pxl-status-green"
                )}>
                  {formatPower(stats.totalPowerWatts)}/{formatPower(stats.availablePowerWatts)}
                </div>
              </div>
              <div className="pxl-station-meter">
                <div
                  className={cn(
                    "pxl-meter-fill",
                    stats.isPowerDeficit ? "bg-red-500" : powerPercent > 80 ? "bg-yellow-500" : "bg-green-500"
                  )}
                  style={{ width: `${powerPercent}%` }}
                />
              </div>
              <div className="pxl-gen-display">
                {[1, 2, 3, 4].map((slotIndex) => {
                  const isUnlocked = slotIndex <= unlockedGenSlots;
                  const userGen = generatorMap.get(slotIndex);
                  const gen = userGen?.generator;

                  return (
                    <div
                      key={slotIndex}
                      className={cn(
                        "pxl-gen-box",
                        !isUnlocked && "pxl-gen-box-locked",
                        gen && "pxl-gen-box-active"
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
                        <div className="pxl-gen-empty" />
                      ) : (
                        <div className="pxl-gen-lock" />
                      )}
                      <div className={cn(
                        "pxl-gen-led",
                        gen ? "bg-yellow-400" : "bg-gray-600"
                      )} />
                    </div>
                  );
                })}
              </div>
              <Link
                href="/shop"
                className="pxl-station-link"
                onClick={(e) => e.stopPropagation()}
              >
                <ShoppingBag className="w-3 h-3" />
                <span>Магазин</span>
              </Link>
            </div>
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

          <PixelCharacter
            x={position.x}
            y={position.y}
            direction={direction}
            isWalking={isWalking}
            walkFrame={walkFrame}
          />

          {stats.isPowerDeficit && (
            <div className="pxl-warning">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              <div className="pxl-warning-text">
                <span>POWER DEFICIT</span>
                <span className="text-[9px]">-50%</span>
              </div>
            </div>
          )}

          {settings.showHints && (
            <div className="pxl-controls-hint">
              <span>WASD / Стрелки / Клик</span>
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
