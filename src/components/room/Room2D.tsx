"use client";

import { useState } from "react";
import { useGame } from "@/context/GameContext";
import { MinerSlot2D } from "./MinerSlot2D";
import { GeneratorSlot2D } from "./GeneratorSlot2D";
import { RoomInventory } from "./RoomInventory";
import { GeneratorShopModal } from "@/components/generators/GeneratorShopModal";
import { cn } from "@/lib/utils";

export function Room2D() {
  const { profile, stats, generators, userGenerators, isLoading, error } = useGame();
  const [selectedMinerSlot, setSelectedMinerSlot] = useState<number | null>(null);
  const [selectedGenSlot, setSelectedGenSlot] = useState<number | null>(null);
  const [showGenShop, setShowGenShop] = useState(false);

  if (isLoading) {
    return (
      <div className="relative w-full aspect-[16/10] md:aspect-[16/8] bg-gradient-to-b from-room-wall to-room-wall-dark rounded-2xl overflow-hidden animate-pulse">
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

  const minerRows = Math.ceil(totalSlots / 6);
  const minersPerRow = Math.min(totalSlots, 6);

  return (
    <>
      <div className="relative w-full overflow-hidden rounded-2xl border-4 border-room-frame shadow-2xl">
        <div className="relative aspect-[16/10] md:aspect-[16/8] bg-gradient-to-b from-room-wall to-room-wall-dark overflow-hidden">
          <div className="absolute inset-0 opacity-10">
            <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent,transparent_40px,rgba(255,255,255,0.03)_40px,rgba(255,255,255,0.03)_41px)]" />
            <div className="absolute inset-0 bg-[repeating-linear-gradient(0deg,transparent,transparent_40px,rgba(255,255,255,0.03)_40px,rgba(255,255,255,0.03)_41px)]" />
          </div>

          <div className="absolute top-2 left-4 right-4 flex items-center gap-2 z-20">
            <div className="room-window">
              <div className="absolute inset-1 bg-gradient-to-b from-sky-900/40 to-sky-800/20 rounded" />
              <div className="absolute top-2 left-2 w-4 h-4 rounded-full bg-yellow-200/30 blur-sm" />
            </div>
            <div className="flex-1" />
            <div className="room-ac-unit">
              <div className="room-ac-vent" />
              <div className="room-ac-vent" />
              <div className="room-ac-vent" />
            </div>
          </div>

          <div className="absolute top-[15%] left-4 right-4 z-10">
            <div className="room-shelf-label">Генераторы</div>
            <div className="room-shelf">
              <div className="room-shelf-top" />
              <div className="flex items-end justify-center gap-2 md:gap-4 px-2 py-2">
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
            </div>
          </div>

          <div className="absolute bottom-0 left-0 right-0 h-[45%] bg-gradient-to-t from-room-floor via-room-floor to-room-floor-light">
            <div className="absolute inset-0 opacity-20">
              <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent,transparent_60px,rgba(0,0,0,0.1)_60px,rgba(0,0,0,0.1)_61px)]" />
            </div>
            <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-b from-black/20 to-transparent" />
          </div>

          <div className="absolute bottom-[10%] left-4 right-4 z-10">
            <div className="room-shelf-label">Серверная стойка</div>
            <div className="room-rack">
              <div className="room-rack-frame">
                <div className="room-rack-top" />
                <div className={cn(
                  "grid gap-1.5 md:gap-2 p-2 md:p-3",
                  minersPerRow <= 3 ? "grid-cols-3" : minersPerRow <= 4 ? "grid-cols-4" : minersPerRow <= 5 ? "grid-cols-5" : "grid-cols-6"
                )}>
                  {Array.from({ length: totalSlots }, (_, i) => i).map((slotIndex) => (
                    <MinerSlot2D
                      key={slotIndex}
                      slotIndex={slotIndex}
                      userMiner={slotMiners.get(slotIndex)}
                      isSelected={selectedMinerSlot === slotIndex}
                      onPlaceClick={handleMinerSlotClick}
                    />
                  ))}
                </div>
                <div className="room-rack-bottom">
                  <div className="room-rack-led room-rack-led-green" />
                  <div className="room-rack-led room-rack-led-red" />
                  <div className="room-rack-led room-rack-led-yellow" />
                </div>
              </div>
            </div>
          </div>

          <div className="absolute bottom-2 right-4 w-8 h-12 md:w-10 md:h-16 bg-gradient-to-t from-gray-700 to-gray-600 rounded-t-lg shadow-lg">
            <div className="absolute top-2 left-1/2 -translate-x-1/2 w-4 h-4 md:w-5 md:h-5 rounded-sm bg-gray-800" />
            <div className={cn(
              "absolute top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full",
              stats.usedSlots > 0 ? "bg-green-400 animate-pulse shadow-lg shadow-green-400/50" : "bg-gray-500"
            )} />
          </div>

          <div className="absolute top-4 right-4 flex gap-2 z-20">
            {stats.isPowerDeficit && (
              <div className="room-warning-light animate-blink" />
            )}
          </div>

          {stats.isPowerDeficit && (
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none">
              <div className="room-power-warning">
                <span className="text-xs md:text-sm font-bold">⚡ НЕДОСТАТОК МОЩНОСТИ</span>
                <span className="text-[10px] md:text-xs opacity-80">Добыча снижена на 50%</span>
              </div>
            </div>
          )}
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
