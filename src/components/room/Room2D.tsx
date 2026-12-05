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
import { AlertTriangle, ShoppingBag } from "lucide-react";
import { GeneratorVisual } from "@/components/generators/GeneratorVisual";

const MAX_SLOTS = 24;
const SLOTS_PER_SHELF = 4;

export function Room2D() {
  const { profile, stats, generators, userGenerators, isLoading, error } = useGame();
  const { settings } = useSettings();
  const [selectedMinerSlot, setSelectedMinerSlot] = useState<number | null>(null);
  const roomRef = useRef<HTMLDivElement | null>(null);

  const obstacles = useMemo(() => [
    { x: 0, y: 50, width: 25, height: 50 },
    { x: 75, y: 50, width: 25, height: 50 },
    { x: 25, y: 50, width: 50, height: 20 },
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

  const unlockedSlots = profile.office_slots;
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

  const numShelves = Math.ceil(MAX_SLOTS / SLOTS_PER_SHELF);

  const shelves = Array.from({ length: numShelves }, (_, shelfIndex) => {
    const startSlot = shelfIndex * SLOTS_PER_SHELF;
    const slots = Array.from({ length: SLOTS_PER_SHELF }, (_, i) => {
      const slotIndex = startSlot + i;
      const isUnlocked = slotIndex < unlockedSlots;
      const userMiner = slotMiners.get(slotIndex);
      return { slotIndex, isUnlocked, userMiner };
    });
    return { shelfIndex, slots };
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

          <div className="pxl-rack-area">
            <div className="pxl-rack-frame">
              <div className="pxl-rack-header">
                <div className={cn(
                  "pxl-rack-led",
                  stats.usedSlots > 0 ? "pxl-led-on" : "pxl-led-off"
                )} />
                <span className="pxl-rack-title">MINING RACK</span>
                <span className="pxl-rack-count">{stats.usedSlots}/{unlockedSlots}</span>
              </div>

              <div className="pxl-rack-body">
                <div className="pxl-rack-side pxl-rack-left" />
                <div className="pxl-rack-side pxl-rack-right" />

                <div className="pxl-rack-shelves">
                  {shelves.map(({ shelfIndex, slots }) => (
                    <div key={shelfIndex} className="pxl-shelf">
                      <div className="pxl-shelf-wood">
                        <div className="pxl-shelf-highlight" />
                      </div>
                      <div className="pxl-shelf-slots">
                        {slots.map(({ slotIndex, isUnlocked, userMiner }) => (
                          <div
                            key={slotIndex}
                            className="pxl-slot-wrapper"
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
                      <div className="pxl-shelf-support" />
                      <div className="pxl-shelf-leds">
                        {slots.map(({ slotIndex, userMiner }) => (
                          <div
                            key={slotIndex}
                            className={cn(
                              "pxl-sled",
                              userMiner ? "pxl-sled-on" : "pxl-sled-off"
                            )}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pxl-rack-cables">
                  <div className="pxl-cable pxl-cable-1" />
                  <div className="pxl-cable pxl-cable-2" />
                  <div className="pxl-cable pxl-cable-3" />
                </div>
              </div>

              <div className="pxl-rack-footer">
                <div className="pxl-rack-vent" />
                <div className="pxl-rack-vent" />
                <div className="pxl-rack-vent" />
              </div>
            </div>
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
