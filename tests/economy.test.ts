import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_BOOST_PERCENT,
  MAX_DECOR_PERCENT,
  calculateAvailablePower,
  distributePower,
  findAvailableGeneratorSlot,
  findAvailableSlot,
  getGeneratorSlotUpgradeCost,
  getOfficeStats,
  getSlotUpgradeCost,
} from "@/lib/game/economy";
import { generator, miner, owned, ownedGen } from "./fixtures";

describe("distributePower", () => {
  // Энергия раздаётся по порядку слотов, как в SQL calculate_offline_earnings
  it("powers miners in slot order, regardless of array order", () => {
    const cat = [miner(1, 1, 50), miner(2, 2, 50)];
    const a = owned(1, 0, "a");
    const b = owned(2, 1, "b");
    const res = distributePower([b, a], cat, 50);
    assert.deepEqual(Array.from(res.poweredIds), ["a"]);
    assert.equal(res.poweredWatts, 50);
    assert.equal(res.poweredIncome, 1);
  });

  // SQL-цикл не прерывается: следующий маленький майнер может получить питание
  it("skips a miner that does not fit but keeps powering smaller ones after it", () => {
    const cat = [miner(1, 1, 40), miner(2, 5, 100), miner(3, 0.5, 20)];
    const res = distributePower(
      [owned(1, 0, "a"), owned(2, 1, "big"), owned(3, 2, "c")],
      cat,
      60
    );
    assert.deepEqual(Array.from(res.poweredIds).sort(), ["a", "c"]);
    assert.equal(res.poweredWatts, 60);
    assert.equal(res.poweredIncome, 1.5);
  });

  it("powers nothing without generators", () => {
    const res = distributePower([owned(1, 0)], [miner(1, 1, 10)], 0);
    assert.equal(res.poweredIds.size, 0);
    assert.equal(res.poweredIncome, 0);
  });

  it("ignores miners missing from the catalog", () => {
    const res = distributePower([owned(999, 0)], [miner(1, 1, 10)], 1000);
    assert.equal(res.poweredIds.size, 0);
  });
});

describe("calculateAvailablePower", () => {
  it("counts only generators in unlocked slots 1..N", () => {
    const cat = [generator(1, 100), generator(2, 500)];
    const gens = [ownedGen(1, 1), ownedGen(2, 2), ownedGen(2, 0)];
    assert.equal(calculateAvailablePower(gens, cat, 1), 100);
    assert.equal(calculateAvailablePower(gens, cat, 2), 600);
  });
});

describe("getOfficeStats", () => {
  const cat = [miner(1, 1, 50), miner(2, 3, 50)];
  const gens = [ownedGen(1, 1)];
  const genCat = [generator(1, 50)];

  it("separates placed and inventory miners and reports power deficit", () => {
    const um = [owned(1, 0, "p1"), owned(2, 1, "p2"), owned(1, null, "inv")];
    const stats = getOfficeStats(um, cat, 6, gens, genCat, 1);

    assert.equal(stats.usedSlots, 2);
    assert.equal(stats.availableSlots, 4);
    assert.equal(stats.inventoryMiners.length, 1);
    assert.equal(stats.totalOvkPerMinute, 4);
    assert.equal(stats.totalPowerWatts, 100);
    assert.equal(stats.poweredPowerWatts, 50);
    assert.equal(stats.effectiveOvkPerMinute, 1);
    assert.equal(stats.powerEfficiency, 0.25);
    assert.equal(stats.isPowerDeficit, true);
  });

  it("applies boost and decor bonuses to powered income only", () => {
    const stats = getOfficeStats([owned(1, 0)], cat, 6, gens, genCat, 1, {
      boostPercent: 10,
      decorPercent: 5,
    });
    assert.equal(stats.incomeMultiplier, 1.15);
    assert.ok(Math.abs(stats.effectiveOvkPerMinute - 1.15) < 1e-12);
    assert.equal(stats.isPowerDeficit, false);
  });

  it("caps bonuses at server limits and clamps negatives to zero", () => {
    const capped = getOfficeStats([owned(1, 0)], cat, 6, gens, genCat, 1, {
      boostPercent: 999,
      decorPercent: 999,
    });
    assert.equal(capped.boostPercent, MAX_BOOST_PERCENT);
    assert.equal(capped.decorPercent, MAX_DECOR_PERCENT);
    assert.equal(capped.incomeMultiplier, 1 + (MAX_BOOST_PERCENT + MAX_DECOR_PERCENT) / 100);

    const negative = getOfficeStats([owned(1, 0)], cat, 6, gens, genCat, 1, {
      boostPercent: -20,
      decorPercent: -1,
    });
    assert.equal(negative.incomeMultiplier, 1);
  });

  it("reports full efficiency for an empty office", () => {
    const stats = getOfficeStats([], cat, 6, [], genCat, 1);
    assert.equal(stats.powerEfficiency, 1);
    assert.equal(stats.isPowerDeficit, false);
    assert.equal(stats.effectiveOvkPerMinute, 0);
  });
});

describe("slot helpers", () => {
  it("findAvailableSlot returns the first free 0-based slot", () => {
    assert.equal(findAvailableSlot([owned(1, 0), owned(1, 2)], 3), 1);
    assert.equal(findAvailableSlot([owned(1, 0), owned(1, 1)], 2), null);
    assert.equal(findAvailableSlot([owned(1, null)], 1), 0);
  });

  it("findAvailableGeneratorSlot returns the first free 1-based slot", () => {
    assert.equal(findAvailableGeneratorSlot([ownedGen(1, 1)], 2), 2);
    assert.equal(findAvailableGeneratorSlot([ownedGen(1, 1)], 1), null);
  });

  it("upgrade costs grow exponentially from the base", () => {
    assert.equal(getSlotUpgradeCost(6), 10);
    assert.equal(getSlotUpgradeCost(7), 15);
    assert.equal(getSlotUpgradeCost(3), 10);
    assert.equal(getGeneratorSlotUpgradeCost(1), 100);
    assert.equal(getGeneratorSlotUpgradeCost(2), 250);
  });
});
