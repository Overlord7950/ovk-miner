import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getMinerBufferCap,
  getMinerReleaseExp,
  getMinerReleaseGain,
  minerCycleId,
  withTimeout,
  projectMinerBuffer,
} from "../src/lib/game/buffer";
import {
  validateCatalogId,
  validateCatalogPatch,
  validateGrant,
  validateProgress,
  validateSettingKey,
  validateSettingValue,
} from "../src/lib/admin/tools";

describe("per-miner buffer", () => {
  it("gives the starter miner a 5 OVK buffer and 50 EXP", () => {
    assert.equal(getMinerBufferCap(0.01), 5);
    assert.equal(getMinerReleaseExp(1, 0), 50);
    assert.equal(getMinerReleaseGain(50, 5, 5), 50);
  });

  it("scales EXP with tier and upgrade level", () => {
    assert.equal(getMinerReleaseExp(2, 0), 75);
    assert.equal(getMinerReleaseExp(10, 0), 275);
    assert.equal(getMinerReleaseExp(1, 3), 88);
    assert.ok(getMinerReleaseExp(5, 2) > getMinerReleaseExp(5, 1));
  });

  it("gives EXP proportional to fill", () => {
    assert.equal(getMinerReleaseGain(50, 2.5, 5), 25);
    assert.equal(getMinerReleaseGain(50, 0, 5), 0);
    assert.equal(getMinerReleaseGain(50, 10, 5), 50);
  });

  it("projects accrual up to the cap and keeps idle buffers frozen", () => {
    const snap = { userMinerId: "a", powered: true, rate: 0.01, cap: 5, amount: 1, expFull: 50, lastReleaseAt: null };
    const at = 1_000_000;
    const ten = projectMinerBuffer(snap, at, at + 10 * 60_000, null);
    assert.ok(Math.abs(ten.amount - 1.1) < 1e-9);
    const full = projectMinerBuffer(snap, at, at + 1000 * 60_000, null);
    assert.equal(full.amount, 5);
    assert.equal(full.isFull, true);
    assert.equal(full.expGain, 50);
    const idle = projectMinerBuffer({ ...snap, rate: 0 }, at, at + 1000 * 60_000, null);
    assert.equal(idle.amount, 1);
    assert.equal(idle.isFull, false);
  });

  it("keys full-buffer alerts by release cycle", () => {
    assert.notEqual(minerCycleId("a", null), minerCycleId("a", "2026-01-01T00:00:00Z"));
  });
});

describe("admin tool validation", () => {
  it("validates catalog patches", () => {
    assert.equal(validateCatalogPatch("miners", { price_ovk: "0" }).ok, false);
    assert.equal(validateCatalogPatch("miners", { tier: "11" }).ok, false);
    assert.equal(validateCatalogPatch("miners", { id: 5 }).ok, false);
    assert.equal(validateCatalogPatch("decor", { bonus_percent: 12 }).ok, false);
    assert.equal(validateCatalogPatch("racks", { capacity: "1" }).ok, false);
    const ok = validateCatalogPatch("generators", { name: "  Солнечная   панель ", power_output_watts: "500" });
    assert.deepEqual(ok, { ok: true, value: { name: "Солнечная панель", power_output_watts: 500 } });
  });

  it("validates catalog ids", () => {
    assert.equal(validateCatalogId("miners", "abc").ok, false);
    assert.deepEqual(validateCatalogId("miners", "12"), { ok: true, value: 12 });
    assert.deepEqual(validateCatalogId("decor", "poster_hodl"), { ok: true, value: "poster_hodl" });
    assert.equal(validateCatalogId("decor", "x; drop").ok, false);
  });

  it("validates game settings", () => {
    assert.equal(validateSettingKey("Music").ok, false);
    assert.equal(validateSettingKey("event_bonus").ok, true);
    assert.equal(validateSettingValue("music_config", "[1]").ok, false);
    assert.equal(validateSettingValue("music_config", "{oops").ok, false);
    assert.deepEqual(validateSettingValue("music_config", '{ "preset": "x" }'), { ok: true, value: '{"preset":"x"}' });
    assert.deepEqual(validateSettingValue("motd", " Привет "), { ok: true, value: "Привет" });
  });

  it("validates player progress and grants", () => {
    assert.equal(validateProgress(0, 0).ok, false);
    assert.equal(validateProgress(5, -1).ok, false);
    assert.equal(validateProgress(5, 100).ok, true);
    assert.equal(validateGrant(1, 21).ok, false);
    assert.equal(validateGrant(1.5, 1).ok, false);
    assert.equal(validateGrant(3, 2).ok, true);
  });
});

describe("buffer sync and pool EXP", () => {
  it("applies the pool EXP factor like claim_buffer", () => {
    assert.equal(getMinerReleaseGain(50, 5, 5, 2), 100);
    assert.equal(getMinerReleaseGain(50, 2.5, 5, 2), 50);
    assert.equal(getMinerReleaseGain(75, 1, 3, 2), 50);
    assert.equal(getMinerReleaseGain(50, 5, 5, 0), 50);
    assert.equal(getMinerReleaseGain(50, 5, 5, Number.NaN), 50);
  });

  it("resolves before the timeout", async () => {
    assert.equal(await withTimeout(Promise.resolve(7), 50), 7);
  });

  it("rejects a hung request after the timeout", async () => {
    const hung = new Promise<number>(() => undefined);
    await assert.rejects(withTimeout(hung, 10, "timeout"), /timeout/);
  });

  it("passes through the original error", async () => {
    await assert.rejects(withTimeout(Promise.reject(new Error("boom")), 50), /boom/);
  });
});
