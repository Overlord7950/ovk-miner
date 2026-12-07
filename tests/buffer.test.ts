import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BOOST_DURATION_MS,
  BUFFER_CAP_MINUTES,
  bufferCycleId,
  getAveragePlacedTier,
  getBoostOverlapMinutes,
  getBufferCap,
  getBufferClaimExp,
  getBufferFill,
  isBufferFull,
  projectBuffer,
} from "../src/lib/game/buffer";

describe("buffer projection", () => {
  it("accrues linearly from the snapshot", () => {
    const v = projectBuffer({ amount: 1, at: 0, boostUntil: null }, 2, 60_000 * 3);
    assert.equal(v, 7);
  });

  it("caps at rate times cap minutes and never drops below stored amount", () => {
    assert.equal(getBufferCap(1), BUFFER_CAP_MINUTES);
    const capped = projectBuffer({ amount: 0, at: 0, boostUntil: null }, 1, 60_000 * 10_000);
    assert.equal(capped, BUFFER_CAP_MINUTES);
    const kept = projectBuffer({ amount: 1000, at: 0, boostUntil: null }, 1, 60_000);
    assert.equal(kept, 1000);
  });

  it("returns stored amount when rate is zero or invalid", () => {
    assert.equal(projectBuffer({ amount: 5, at: 0, boostUntil: null }, 0, 1e9), 5);
    assert.equal(projectBuffer({ amount: -5, at: 0, boostUntil: null }, Number.NaN, 1e9), 0);
  });

  it("adds 50% during the boost window only", () => {
    const until = BOOST_DURATION_MS;
    assert.equal(getBoostOverlapMinutes(0, 10 * 60_000, until), 2);
    assert.equal(getBoostOverlapMinutes(60_000, 10 * 60_000, until), 1);
    assert.equal(getBoostOverlapMinutes(0, 10 * 60_000, null), 0);
    const v = projectBuffer({ amount: 0, at: 0, boostUntil: until }, 1, 10 * 60_000);
    assert.equal(v, 11);
  });
});

describe("buffer fill and exp", () => {
  it("computes fill and full state", () => {
    assert.equal(getBufferFill(50, 100), 0.5);
    assert.equal(getBufferFill(500, 100), 1);
    assert.equal(getBufferFill(5, 0), 0);
    assert.equal(isBufferFull(100, 100), true);
    assert.equal(isBufferFull(50, 100), false);
    assert.equal(isBufferFull(0, 0), false);
  });

  it("scales exp with tier and amount", () => {
    assert.equal(getBufferClaimExp(0, 5), 0);
    assert.ok(getBufferClaimExp(100, 10) > getBufferClaimExp(100, 1));
    assert.ok(getBufferClaimExp(1e6, 1) > getBufferClaimExp(1, 1));
    assert.ok(getBufferClaimExp(1e300, 10) <= 500);
    assert.equal(getAveragePlacedTier([]), 1);
    assert.equal(getAveragePlacedTier([2, 4]), 3);
  });

  it("uses the claim timestamp as alert cycle id", () => {
    assert.equal(bufferCycleId(null), "initial");
    assert.equal(bufferCycleId("2026-01-01"), "2026-01-01");
  });
});
