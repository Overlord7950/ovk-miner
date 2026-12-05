"use client";

import { useState } from "react";
import { useGame } from "@/context/GameContext";
import { MinerSlot2D } from "./MinerSlot2D";
import { GeneratorSlot2D } from "./GeneratorSlot2D";
import { RoomInventory } from "./RoomInventory";
import { GeneratorShopModal } from "@/components/generators/GeneratorShopModal";
import { cn } from "@/lib/utils";
import { formatPower } from "@/lib/utils";
import { AlertTriangle } from "lucide-react";

export function Room2D() {
  const { profile, stats, generators, userGenerators, isLoading, error } = useGame();
  const [selectedMinerSlot, setSelectedMinerSlot] = useState<number | null>(null);
  const [selectedGenSlot, setSelectedGenSlot] = useState<number | null>(null);
  const [showGenShop, setShowGenShop] = useState(false);

  if (isLoading) {
    return (
      <div className="rc-room-wrapper">
        <div className="rc-room animate-pulse">
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-20 h-20 rounded-full bg-ovk-500/30 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !profile || !stats) {
    return null;
  }

  const totalSlots = profile.office_slots;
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

  const handleGenSlotClick = (index: number) => {
    setSelectedGenSlot(index);
    setShowGenShop(true);
  };

  const handleMinerPlaced = () => {
    setSelectedMinerSlot(null);
  };

  const handleGenShopClose = () => {
    setShowGenShop(false);
    setSelectedGenSlot(null);
  };

  const powerPercent = stats.availablePowerWatts > 0
    ? Math.min((stats.totalPowerWatts / stats.availablePowerWatts) * 100, 100)
    : 0;

  const shelvesPerRow = 4;
  const slotsPerShelf = 2;
  const slotsPerRow = shelvesPerRow * slotsPerShelf;
  const numRows = Math.ceil(totalSlots / slotsPerRow);

  return (
    <>
      <div className="rc-room-wrapper">
        <div className="rc-room">
          <div className="rc-wall">
            <div className="rc-wall-panel rc-wall-panel-1" />
            <div className="rc-wall-panel rc-wall-panel-2" />
            <div className="rc-wall-panel rc-wall-panel-3" />

            <div className="rc-window">
              <div className="rc-window-sky">
                <div className="rc-cloud rc-cloud-1" />
                <div className="rc-cloud rc-cloud-2" />
                <div className="rc-sun" />
              </div>
              <div className="rc-blinds">
                {[...Array(8)].map((_, i) => (
                  <div key={i} className="rc-blind" />
                ))}
              </div>
              <div className="rc-window-sill" />
            </div>

            <div className="rc-ac-unit">
              <div className="rc-ac-body">
                <div className="rc-ac-vent-row">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="rc-ac-vent" />
                  ))}
                </div>
                <div className="rc-ac-led animate-pulse" />
              </div>
            </div>

            <div className="rc-poster rc-poster-ovk">
              <div className="rc-poster-frame">
                <span className="rc-poster-title">OVK</span>
                <span className="rc-poster-sub">MINING</span>
                <div className="rc-poster-coin animate-float" />
              </div>
            </div>

            <div className="rc-poster rc-poster-chart">
              <div className="rc-chart-bars">
                <div className="rc-chart-bar" style={{ height: "40%" }} />
                <div className="rc-chart-bar" style={{ height: "60%" }} />
                <div className="rc-chart-bar" style={{ height: "45%" }} />
                <div className="rc-chart-bar" style={{ height: "80%" }} />
                <div className="rc-chart-bar animate-pulse" style={{ height: "95%" }} />
              </div>
            </div>

            <div className="rc-clock">
              <div className="rc-clock-face">
                <div className="rc-clock-center" />
                <div className="rc-clock-hand-h" />
                <div className="rc-clock-hand-m animate-spin-slow" />
              </div>
            </div>

            <div className="rc-wall-shelf">
              <div className="rc-shelf-board" />
              <div className="rc-shelf-items">
                <div className="rc-trophy" />
                <div className="rc-books">
                  <div className="rc-book rc-book-1" />
                  <div className="rc-book rc-book-2" />
                  <div className="rc-book rc-book-3" />
                </div>
                <div className="rc-plant-small">
                  <div className="rc-plant-pot-sm" />
                  <div className="rc-plant-leaves-sm" />
                </div>
              </div>
            </div>
          </div>

          <div className="rc-floor">
            <div className="rc-floor-wood" />
            <div className="rc-floor-shadow" />
          </div>

          <div className="rc-workstation">
            <div className="rc-desk">
              <div className="rc-desk-surface" />
              <div className="rc-desk-drawer" />
              <div className="rc-desk-legs" />
            </div>

            <div className="rc-pc-setup">
              <div className="rc-monitor">
                <div className="rc-monitor-screen">
                  <div className="rc-screen-content">
                    <div className="rc-screen-line rc-screen-line-1" />
                    <div className="rc-screen-line rc-screen-line-2" />
                    <div className="rc-screen-graph" />
                  </div>
                </div>
                <div className="rc-monitor-base" />
              </div>
              <div className="rc-keyboard" />
              <div className="rc-mouse" />
              <div className="rc-coffee-mug">
                <div className="rc-steam animate-float" />
              </div>
            </div>

            <div className="rc-chair">
              <div className="rc-chair-back" />
              <div className="rc-chair-seat" />
              <div className="rc-chair-wheels" />
            </div>

            <div className="rc-operator">
              <div className="rc-op-head">
                <div className="rc-op-hair" />
                <div className="rc-op-face" />
              </div>
              <div className="rc-op-body" />
              <div className="rc-op-arms">
                <div className="rc-op-arm rc-op-arm-l" />
                <div className="rc-op-arm rc-op-arm-r animate-typing" />
              </div>
            </div>

            <div className="rc-plant-big">
              <div className="rc-plant-pot-lg" />
              <div className="rc-plant-stem" />
              <div className="rc-plant-leaf rc-leaf-1" />
              <div className="rc-plant-leaf rc-leaf-2" />
              <div className="rc-plant-leaf rc-leaf-3" />
            </div>
          </div>

          <div className="rc-generator-station">
            <div className="rc-gen-cabinet">
              <div className="rc-gen-top">
                <div className="rc-gen-label">POWER STATION</div>
                <div className="rc-gen-meter">
                  <div className="rc-meter-display">
                    <span className={cn(
                      "font-mono text-[8px] md:text-[10px]",
                      stats.isPowerDeficit ? "text-red-400" : "text-green-400"
                    )}>
                      {formatPower(stats.availablePowerWatts)}
                    </span>
                  </div>
                  <div className="rc-meter-bar">
                    <div
                      className={cn(
                        "rc-meter-fill",
                        stats.isPowerDeficit ? "bg-red-500" : powerPercent > 80 ? "bg-yellow-500" : "bg-green-400"
                      )}
                      style={{ width: `${powerPercent}%` }}
                    />
                  </div>
                </div>
              </div>
              <div className="rc-gen-slots">
                {[1, 2, 3, 4].map((slotIndex) => {
                  const isUnlocked = slotIndex <= unlockedGenSlots;
                  const userGen = generatorMap.get(slotIndex);
                  return (
                    <div key={slotIndex} className="rc-gen-slot-wrapper">
                      <GeneratorSlot2D
                        slotIndex={slotIndex}
                        userGenerator={userGen}
                        isUnlocked={isUnlocked}
                        isSelected={selectedGenSlot === slotIndex}
                        onSlotClick={handleGenSlotClick}
                      />
                      <div className={cn(
                        "rc-gen-led",
                        userGen?.generator ? "bg-yellow-400 animate-pulse" : "bg-gray-600"
                      )} />
                    </div>
                  );
                })}
              </div>
              <div className="rc-gen-bottom">
                <div className="rc-gen-vent" />
                <div className="rc-gen-vent" />
                <div className="rc-gen-vent" />
              </div>
            </div>
            <div className="rc-cables">
              <div className="rc-cable rc-cable-1" />
              <div className="rc-cable rc-cable-2" />
            </div>
          </div>

          <div className="rc-mining-area">
            <div className="rc-area-header">
              <div className="rc-status-led-container">
                <div className={cn(
                  "rc-status-led",
                  stats.usedSlots > 0 ? "bg-green-400 shadow-green-400/50 animate-pulse" : "bg-gray-500"
                )} />
              </div>
              <span className="rc-area-title">MINING FARM</span>
              <span className="rc-area-count">{stats.usedSlots}/{totalSlots}</span>
            </div>

            <div className="rc-shelves-container">
              {Array.from({ length: numRows }, (_, rowIndex) => {
                const rowStart = rowIndex * slotsPerRow;
                const rowSlots = Math.min(slotsPerRow, totalSlots - rowStart);
                const numShelves = Math.ceil(rowSlots / slotsPerShelf);

                return (
                  <div key={rowIndex} className="rc-shelf-row">
                    <div className="rc-shelf-unit">
                      <div className="rc-shelf-back" />
                      <div className="rc-shelf-sides" />
                      <div className="rc-miners-row">
                        {Array.from({ length: numShelves }, (_, shelfIndex) => {
                          const shelfStart = rowStart + shelfIndex * slotsPerShelf;
                          const shelfSlots = Math.min(slotsPerShelf, totalSlots - shelfStart);

                          return (
                            <div key={shelfIndex} className="rc-miner-shelf">
                              <div className="rc-shelf-platform">
                                <div className="rc-platform-surface" />
                                {Array.from({ length: shelfSlots }, (_, slotInShelf) => {
                                  const slotIndex = shelfStart + slotInShelf;
                                  return (
                                    <MinerSlot2D
                                      key={slotIndex}
                                      slotIndex={slotIndex}
                                      userMiner={slotMiners.get(slotIndex)}
                                      isSelected={selectedMinerSlot === slotIndex}
                                      onPlaceClick={handleMinerSlotClick}
                                    />
                                  );
                                })}
                              </div>
                              <div className="rc-shelf-bracket-l" />
                              <div className="rc-shelf-bracket-r" />
                            </div>
                          );
                        })}
                      </div>
                      <div className="rc-shelf-base">
                        <div className="rc-base-panel" />
                        <div className="rc-base-leds">
                          {Array.from({ length: 4 }, (_, i) => (
                            <div
                              key={i}
                              className={cn(
                                "rc-base-led",
                                slotMiners.has(rowStart + i) ? "bg-green-400 animate-blink" : "bg-gray-700"
                              )}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {stats.isPowerDeficit && (
            <div className="rc-power-warning">
              <div className="rc-warning-sign animate-pulse">
                <AlertTriangle className="w-5 h-5 md:w-6 md:h-6 text-red-500" />
                <div className="rc-warning-text">
                  <span>POWER DEFICIT</span>
                  <span className="text-[10px] opacity-70">-50% Mining Rate</span>
                </div>
              </div>
            </div>
          )}

          <div className="rc-room-lights">
            <div className="rc-light rc-light-1" />
            <div className="rc-light rc-light-2" />
            <div className="rc-light rc-light-3" />
          </div>
        </div>
      </div>

      <RoomInventory
        selectedSlot={selectedMinerSlot}
        onPlaced={handleMinerPlaced}
        onCancel={() => setSelectedMinerSlot(null)}
      />

      {showGenShop && (
        <GeneratorShopModal
          selectedSlot={selectedGenSlot}
          onClose={handleGenShopClose}
        />
      )}
    </>
  );
}
