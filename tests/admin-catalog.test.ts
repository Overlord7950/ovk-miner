import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getMinerCapacity,
  getRackIndex,
  getRackLayout,
  getRackSlotRanges,
  MAX_RACK_CAPACITY,
  SLOTS_PER_RACK,
} from "@/lib/game/placement";
import {
  parseSprite,
  rarityToTier,
  validateDecorDraft,
  validateMinerDraft,
  validateRackDraft,
} from "@/lib/admin/catalog";
import { isShowcaseMiner } from "@/lib/game/showcase";

describe("rack layout", () => {
  it("legacy profiles keep 6 slots per rack", () => {
    assert.equal(getMinerCapacity({ rack_count: 3 }), 3 * SLOTS_PER_RACK);
    assert.deepEqual(
      getRackSlotRanges({ rack_count: 2 }).map((r) => [r.start, r.cap]),
      [[0, 6], [6, 6]]
    );
  });

  it("custom racks add their own capacity contiguously", () => {
    const owner = { rack_count: 3, rack_layout: [{ id: null, cap: 6 }, { id: 4, cap: 10 }, { id: 7, cap: 4 }] };
    assert.equal(getMinerCapacity(owner), 20);
    assert.equal(getRackIndex(15, owner), 1);
    assert.equal(getRackIndex(16, owner), 2);
  });

  it("starter rack is always standard and capacity is clamped", () => {
    const layout = getRackLayout({ rack_count: 2, rack_layout: [{ id: 9, cap: 2 }, { id: 1, cap: 99 }] });
    assert.deepEqual(layout[0], { id: null, cap: SLOTS_PER_RACK });
    assert.equal(layout[1].cap, MAX_RACK_CAPACITY);
  });
});

describe("admin catalog validation", () => {
  it("accepts a valid miner and derives tier from rarity", () => {
    const r = validateMinerDraft({
      name: "Pixel Rig",
      rarity: "epic",
      number: "",
      powerWatts: "120",
      ovkPerMinute: "0.5",
      price: "100",
      sprite: "",
    });
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.value.tier, rarityToTier("epic"));
      assert.equal(r.value.id, null);
    }
  });

  it("rejects miner numbers inside the built-in catalog", () => {
    const r = validateMinerDraft({
      name: "Clash",
      rarity: "common",
      number: "50",
      powerWatts: "10",
      ovkPerMinute: "1",
      price: "1",
      sprite: "",
    });
    assert.equal(r.ok, false);
  });

  it("validates decor slot and rack capacity bounds", () => {
    assert.equal(validateDecorDraft({ name: "Lamp", kind: "ceiling", price: "1", bonus: "", sprite: "" }).ok, false);
    assert.equal(validateRackDraft({ name: "Mega", capacity: "13", price: "1", sprite: "" }).ok, false);
    assert.equal(validateRackDraft({ name: "Mini", capacity: "4", price: "10", sprite: "" }).ok, true);
  });

  it("sprite accepts https, local paths and small data urls only", () => {
    assert.equal(parseSprite("https://cdn.example.com/a.png").ok, true);
    assert.equal(parseSprite("/miners/a.png").ok, true);
    assert.equal(parseSprite("data:image/png;base64,iVBORw0KGgo=").ok, true);
    assert.equal(parseSprite("javascript:alert(1)").ok, false);
    assert.equal(parseSprite("http://insecure.example.com/a.png").ok, false);
  });

  it("custom miners are visible in the shop", () => {
    assert.equal(isShowcaseMiner({ id: 101 }), true);
    assert.equal(isShowcaseMiner({ id: 2 }), false);
  });
});
