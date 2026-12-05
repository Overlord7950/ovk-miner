"use client";

import { useState } from "react";
import { useGame } from "@/context/GameContext";
import { MinerSlot2D } from "./MinerSlot2D";
import { GeneratorSlot2D } from "./GeneratorSlot2D";
import { RoomInventory } from "./RoomInventory";
import { GeneratorShopModal } from "@/components/generators/GeneratorShopModal";
import { cn } from "@/lib/utils";
import { formatPower } from "@/lib/utils";
import { Zap, AlertTriangle } from "lucide-react";

export function Room2D() {
  const { profile, stats, generators, userGenerators, isLoading, error } = useGame();
  const [selectedMinerSlot, setSelectedMinerSlot] = useState<number | null>(null);
  const [selectedGenSlot, setSelectedGenSlot] = useState<number | null>(null);
  const [showGenShop, setShowGenShop] = useState(false);

  if (isLoading) {
    return (
      <div className="pixel-room-container animate-pulse">
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-16 h-16 rounded-full bg-ovk-500/20 animate-pulse" />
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

  const slotsPerRack = 3;
  const racksPerRow = 3;
  const slotsPerRow = slotsPerRack * racksPerRow;
  const numRows = Math.ceil(totalSlots / slotsPerRow);

  const powerPercent = stats.availablePowerWatts > 0
    ? Math.min((stats.totalPowerWatts / stats.availablePowerWatts) * 100, 100)
    : 0;

  return (
    <>
      <div className="pixel-room-container">
        <div className="pixel-room">
          <div className="pixel-wall">
            <div className="pixel-wall-texture" />

            <div className="pixel-window pixel-window-1">
              <div className="pixel-window-glass" />
              <div className="pixel-window-blinds">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="pixel-blind-slat" />
                ))}
              </div>
              <div className="pixel-window-frame-h pixel-window-frame-top" />
              <div className="pixel-window-frame-h pixel-window-frame-bottom" />
              <div className="pixel-window-frame-v pixel-window-frame-left" />
              <div className="pixel-window-frame-v pixel-window-frame-right" />
            </div>

            <div className="pixel-window pixel-window-2">
              <div className="pixel-window-glass" />
              <div className="pixel-window-blinds">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="pixel-blind-slat" />
                ))}
              </div>
              <div className="pixel-window-frame-h pixel-window-frame-top" />
              <div className="pixel-window-frame-h pixel-window-frame-bottom" />
              <div className="pixel-window-frame-v pixel-window-frame-left" />
              <div className="pixel-window-frame-v pixel-window-frame-right" />
            </div>

            <div className="pixel-poster">
              <div className="pixel-poster-content">
                <span className="pixel-poster-text">OVK</span>
                <span className="pixel-poster-subtext">MINE</span>
              </div>
            </div>

            <div className="pixel-clock">
              <div className="pixel-clock-face">
                <div className="pixel-clock-hand pixel-clock-hand-h" />
                <div className="pixel-clock-hand pixel-clock-hand-m animate-spin-slow" />
              </div>
            </div>

            <div className="pixel-shelf-decor">
              <div className="pixel-shelf-board" />
              <div className="pixel-trophy" />
              <div className="pixel-book pixel-book-1" />
              <div className="pixel-book pixel-book-2" />
            </div>
          </div>

          <div className="pixel-floor">
            <div className="pixel-floor-tiles" />
          </div>

          <div className="pixel-desk-area">
            <div className="pixel-desk">
              <div className="pixel-desk-top" />
              <div className="pixel-desk-front" />
              <div className="pixel-desk-leg pixel-desk-leg-l" />
              <div className="pixel-desk-leg pixel-desk-leg-r" />
            </div>

            <div className="pixel-monitor">
              <div className="pixel-monitor-screen">
                <div className="pixel-monitor-glow animate-pulse" />
              </div>
              <div className="pixel-monitor-stand" />
            </div>

            <div className="pixel-chair">
              <div className="pixel-chair-back" />
              <div className="pixel-chair-seat" />
              <div className="pixel-chair-base" />
            </div>

            <div className="pixel-character">
              <div className="pixel-char-head" />
              <div className="pixel-char-body" />
              <div className="pixel-char-arm pixel-char-arm-l" />
              <div className="pixel-char-arm pixel-char-arm-r animate-typing" />
            </div>

            <div className="pixel-plant">
              <div className="pixel-plant-pot" />
              <div className="pixel-plant-leaf pixel-plant-leaf-1" />
              <div className="pixel-plant-leaf pixel-plant-leaf-2" />
              <div className="pixel-plant-leaf pixel-plant-leaf-3" />
            </div>
          </div>

          <div className="pixel-generators-section">
            <div className="pixel-section-label">
              <Zap className="w-3 h-3 md:w-4 md:h-4" />
              <span>Генераторы</span>
              <span className={cn(
                "text-[10px] md:text-xs font-mono",
                stats.isPowerDeficit ? "text-red-400" : "text-yellow-400"
              )}>
                {formatPower(stats.totalPowerWatts)}/{formatPower(stats.availablePowerWatts)}
              </span>
            </div>
            <div className="pixel-generators-rack">
              <div className="pixel-rack-top-bar" />
              <div className="pixel-generators-grid">
                {[1, 2, 3, 4].map((slotIndex) => {
                  const isUnlocked = slotIndex <= unlockedGenSlots;
                  const userGen = generatorMap.get(slotIndex);
                  return (
                    <GeneratorSlot2D
                      key={slotIndex}
                      slotIndex={slotIndex}
                      userGenerator={userGen}
                      isUnlocked={isUnlocked}
                      isSelected={selectedGenSlot === slotIndex}
                      onSlotClick={handleGenSlotClick}
                    />
                  );
                })}
              </div>
              <div className="pixel-power-bar">
                <div
                  className={cn(
                    "pixel-power-fill",
                    stats.isPowerDeficit ? "bg-red-500" : powerPercent > 80 ? "bg-yellow-500" : "bg-green-500"
                  )}
                  style={{ width: `${powerPercent}%` }}
                />
              </div>
            </div>
          </div>

          <div className="pixel-miners-section">
            <div className="pixel-section-label">
              <div className={cn(
                "w-2 h-2 rounded-full",
                stats.usedSlots > 0 ? "bg-green-400 animate-pulse" : "bg-gray-500"
              )} />
              <span>Майнинг Ферма</span>
              <span className="text-[10px] md:text-xs text-dark-muted">
                {stats.usedSlots}/{totalSlots}
              </span>
            </div>

            <div className="pixel-racks-container">
              {Array.from({ length: numRows }, (_, rowIndex) => {
                const rowStart = rowIndex * slotsPerRow;
                const rowSlots = Math.min(slotsPerRow, totalSlots - rowStart);
                const numRacks = Math.ceil(rowSlots / slotsPerRack);

                return (
                  <div key={rowIndex} className="pixel-rack-row">
                    {Array.from({ length: numRacks }, (_, rackIndex) => {
                      const rackStart = rowStart + rackIndex * slotsPerRack;
                      const rackSlots = Math.min(slotsPerRack, totalSlots - rackStart);

                      return (
                        <div key={rackIndex} className="pixel-miner-rack">
                          <div className="pixel-rack-frame">
                            <div className="pixel-rack-header">
                              <div className="pixel-rack-led-row">
                                <div className={cn(
                                  "pixel-mini-led",
                                  slotMiners.has(rackStart) || slotMiners.has(rackStart + 1) || slotMiners.has(rackStart + 2)
                                    ? "bg-green-400 animate-blink"
                                    : "bg-gray-600"
                                )} />
                                <div className={cn(
                                  "pixel-mini-led",
                                  stats.isPowerDeficit ? "bg-red-400 animate-blink" : "bg-gray-600"
                                )} />
                              </div>
                              <span className="pixel-rack-num">R{rowIndex * racksPerRow + rackIndex + 1}</span>
                            </div>

                            <div className="pixel-rack-slots">
                              {Array.from({ length: rackSlots }, (_, slotInRack) => {
                                const slotIndex = rackStart + slotInRack;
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

                            <div className="pixel-rack-base">
                              <div className="pixel-rack-vent" />
                              <div className="pixel-rack-vent" />
                              <div className="pixel-rack-vent" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {stats.isPowerDeficit && (
            <div className="pixel-warning-overlay">
              <div className="pixel-warning-box">
                <AlertTriangle className="w-4 h-4 md:w-5 md:h-5 text-red-400" />
                <div className="pixel-warning-text">
                  <span className="font-bold">НЕДОСТАТОК МОЩНОСТИ</span>
                  <span className="text-[10px] md:text-xs opacity-80">Добыча снижена на 50%</span>
                </div>
              </div>
            </div>
          )}

          <div className="pixel-ambient-lights">
            <div className="pixel-ambient-light pixel-ambient-1" />
            <div className="pixel-ambient-light pixel-ambient-2" />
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
