import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_OFFICE_SLOTS,
  SHELF_SLOTS,
  getFreeSlots,
  getMinerStatus,
  getSlotZone,
  getUsableSlotCount,
  isSlotInBounds,
  previewPlacementPower,
  validatePlacement,
} from "@/lib/game/placement";
import { miner, owned } from "./fixtures";

describe("slot layout", () => {
  it("first 6 slots are the room shelf, the rest is the rack", () => {
    assert.equal(SHELF_SLOTS, 6);
    assert.equal(getSlotZone(0), "shelf");
    assert.equal(getSlotZone(5), "shelf");
    assert.equal(getSlotZone(6), "rack");
  });

  it("usable slots are capped by MAX_OFFICE_SLOTS and never negative", () => {
    assert.equal(getUsableSlotCount(6), 6);
    assert.equal(getUsableSlotCount(100), MAX_OFFICE_SLOTS);
    assert.equal(getUsableSlotCount(-3), 0);
    assert.equal(getUsableSlotCount(Number.NaN), 0);
  });

  it("bounds check rejects negative, fractional and out-of-office slots", () => {
    assert.equal(isSlotInBounds(0, 6), true);
    assert.equal(isSlotInBounds(5, 6), true);
    assert.equal(isSlotInBounds(6, 6), false);
    assert.equal(isSlotInBounds(-1, 6), false);
    assert.equal(isSlotInBounds(1.5, 6), false);
    assert.equal(isSlotInBounds(MAX_OFFICE_SLOTS, 1000), false);
  });
});

describe("validatePlacement", () => {
  const inv = owned(1, null, "inv");
  const placed = owned(1, 0, "placed");
  const miners = [inv, placed];

  it("allows placing an inventory miner into a free slot", () => {
    assert.equal(validatePlacement(miners, "inv", 1, 6, "place"), null);
  });

  it("rejects occupied slots", () => {
    assert.equal(validatePlacement(miners, "inv", 0, 6, "place"), "occupied");
  });

  it("rejects slots outside the office (anti-cheat: slot 999)", () => {
    assert.equal(validatePlacement(miners, "inv", 6, 6, "place"), "out_of_bounds");
    assert.equal(validatePlacement(miners, "inv", 999, 6, "place"), "out_of_bounds");
    assert.equal(validatePlacement(miners, "inv", -1, 6, "place"), "invalid_slot");
    assert.equal(validatePlacement(miners, "inv", 0.5, 6, "place"), "invalid_slot");
  });

  it("rejects unknown miners and wrong mode", () => {
    assert.equal(validatePlacement(miners, "nope", 1, 6, "place"), "not_found");
    assert.equal(validatePlacement(miners, "placed", 1, 6, "place"), "already_placed");
    assert.equal(validatePlacement(miners, "inv", 1, 6, "move"), "not_placed");
  });

  it("moves a placed miner to another free slot, not onto itself", () => {
    assert.equal(validatePlacement(miners, "placed", 3, 6, "move"), null);
    assert.equal(validatePlacement(miners, "placed", 0, 6, "move"), "same_slot");
  });

  it("a full office has no free slots", () => {
    const full = Array.from({ length: 6 }, (_, i) => owned(1, i));
    assert.deepEqual(getFreeSlots(full, 6), []);
    assert.equal(validatePlacement([...full, inv], "inv", 2, 6, "place"), "occupied");
  });
});

describe("getFreeSlots", () => {
  it("lists empty usable slots in order", () => {
    assert.deepEqual(getFreeSlots([owned(1, 1), owned(1, 3)], 5), [0, 2, 4]);
  });

  it("ignores miners stuck beyond the office size", () => {
    assert.deepEqual(getFreeSlots([owned(1, 30)], 2), [0, 1]);
  });
});

describe("previewPlacementPower", () => {
  const cat = [miner(1, 1, 50), miner(2, 2, 60)];

  it("reports when the new miner will not get power", () => {
    const res = previewPlacementPower([owned(1, 0, "a"), owned(2, null, "b")], cat, 100, "b", 1);
    assert.equal(res.willBePowered, false);
    assert.deepEqual(res.unpoweredIds, []);
  });

  // Питание раздаётся по порядку слотов: ранний слот вытесняет поздний майнер
  it("reports miners that lose power when placed into an earlier slot", () => {
    const res = previewPlacementPower([owned(1, 3, "a"), owned(2, null, "b")], cat, 100, "b", 0);
    assert.equal(res.willBePowered, true);
    assert.deepEqual(res.unpoweredIds, ["a"]);
  });

  it("moving a miner keeps total consumption the same", () => {
    const res = previewPlacementPower([owned(1, 0, "a"), owned(2, 1, "b")], cat, 200, "b", 4);
    assert.equal(res.willBePowered, true);
    assert.deepEqual(res.unpoweredIds, []);
  });
});

describe("getMinerStatus", () => {
  it("working when powered, no_power otherwise", () => {
    const powered = new Set(["a"]);
    assert.equal(getMinerStatus("a", powered), "working");
    assert.equal(getMinerStatus("b", powered), "no_power");
  });
});
