import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ACHIEVEMENTS,
  MISSIONS,
  countClaimables,
  diffNewClaimables,
  getClaimables,
  expToNextLevel,
  getLevelInfo,
  getNextReset,
  levelForExp,
  levelUpReward,
  totalExpForLevel,
} from "@/lib/game/progression";
import {
  GENERATOR_UPGRADE_OUTPUT,
  MAX_UPGRADE_LEVEL,
  MINER_UPGRADE_INCOME,
  UPGRADE_COST_FACTOR,
  getGeneratorOutput,
  getMinerIncome,
  getUpgradeCost,
  isRgbLevel,
} from "@/lib/game/upgrades";
import { distributePower, getOfficeStats } from "@/lib/game/economy";
import type { Generator, Miner, UserGenerator, UserMiner } from "@/types/game";

const sql = readFileSync(new URL("../supabase/progression-migration.sql", import.meta.url), "utf8");

describe("upgrades", () => {
  it("multipliers and costs match the SQL functions", () => {
    const miner = sql.match(/miner_upgrade_mult[\s\S]*?WHEN 0 THEN ([\d.]+) WHEN 1 THEN ([\d.]+) WHEN 2 THEN ([\d.]+) ELSE ([\d.]+)/);
    const gen = sql.match(/generator_upgrade_mult[\s\S]*?WHEN 0 THEN ([\d.]+) WHEN 1 THEN ([\d.]+) WHEN 2 THEN ([\d.]+) ELSE ([\d.]+)/);
    const cost = sql.match(/upgrade_cost_factor[\s\S]*?WHEN 0 THEN ([\d.]+) WHEN 1 THEN ([\d.]+) WHEN 2 THEN ([\d.]+)/);
    assert.ok(miner && gen && cost);
    assert.deepEqual(miner.slice(1).map(Number), [...MINER_UPGRADE_INCOME]);
    assert.deepEqual(gen.slice(1).map(Number), [...GENERATOR_UPGRADE_OUTPUT]);
    assert.deepEqual(cost.slice(1).map(Number), [...UPGRADE_COST_FACTOR]);
    assert.match(sql, /IF v_level >= 3 THEN/);
    assert.equal(MAX_UPGRADE_LEVEL, 3);
  });

  it("scales stats and stops at +3", () => {
    assert.equal(getMinerIncome({ ovk_per_minute: 10 }, 3), 16);
    assert.equal(getMinerIncome({ ovk_per_minute: 10 }, 9), 16);
    assert.equal(getGeneratorOutput({ power_output_watts: 100 }, 2), 125);
    assert.equal(getUpgradeCost(100, 0), 50);
    assert.equal(getUpgradeCost(100, 2), 200);
    assert.equal(getUpgradeCost(100, 3), null);
    assert.equal(isRgbLevel(3), true);
    assert.equal(isRgbLevel(2), false);
  });

  it("upgraded generators raise available power and fix deficits", () => {
    const miners: Miner[] = [{ id: 1, name: "a", tier: 1, price_ovk: 1, ovk_per_minute: 1, power_watts: 60 }];
    const gens: Generator[] = [{ id: 1, name: "g", tier: 1, price_ovk: 0, power_output_watts: 100, is_starter: true, icon_key: "x" }];
    const placed: UserMiner[] = [
      { id: "m1", user_id: "u", miner_id: 1, slot_index: 0, purchased_at: "", upgrade_level: 3 },
      { id: "m2", user_id: "u", miner_id: 1, slot_index: 1, purchased_at: "" },
    ];
    const base: UserGenerator[] = [{ id: "g1", user_id: "u", generator_id: 1, slot_index: 1, purchased_at: "" }];
    const low = getOfficeStats(placed, miners, 6, base, gens, 1);
    assert.equal(low.isPowerDeficit, true);
    assert.equal(low.effectiveOvkPerMinute, 1.6);
    const boosted = getOfficeStats(placed, miners, 6, [{ ...base[0], upgrade_level: 3 }], gens, 1);
    assert.equal(boosted.availablePowerWatts, 145);
    assert.equal(boosted.isPowerDeficit, false);
    assert.equal(distributePower(placed, miners, 145).poweredIncome, 2.6);
  });
});

describe("levels", () => {
  it("level curve matches SQL", () => {
    assert.match(sql, /50 \+ 20 \* GREATEST\(0, p_level - 1\) \+ 2 \* GREATEST\(0, p_level - 1\) \* GREATEST\(0, p_level - 1\)/);
    assert.match(sql, /ROUND\(p_level \* p_level \* 0\.2, 2\)/);
    assert.equal(expToNextLevel(1), 50);
    assert.equal(expToNextLevel(2), 72);
    assert.equal(levelForExp(49), 1);
    assert.equal(levelForExp(50), 2);
    assert.equal(levelForExp(totalExpForLevel(10)), 10);
    assert.equal(levelUpReward(10), 20);
  });

  it("level info reports progress inside the level", () => {
    const info = getLevelInfo(60);
    assert.equal(info.level, 2);
    assert.equal(info.intoLevel, 10);
    assert.equal(info.needed, 72);
  });

  it("resets happen at UTC boundaries", () => {
    const now = new Date(Date.UTC(2026, 11, 9, 15, 0, 0));
    assert.equal(getNextReset("daily", now).toISOString(), "2026-12-10T00:00:00.000Z");
    assert.equal(getNextReset("weekly", now).toISOString(), "2026-12-14T00:00:00.000Z");
    assert.equal(getNextReset("monthly", now).toISOString(), "2027-01-01T00:00:00.000Z");
  });
});

describe("missions and achievements contract", () => {
  it("every mission is defined identically in SQL", () => {
    for (const m of MISSIONS) {
      const row = `('${m.key}', '${m.cycle}', '${m.counter}', ${m.target}::NUMERIC, ${m.rewardOvk}::NUMERIC, ${m.rewardExp})`;
      assert.ok(sql.includes(row), row);
    }
  });

  it("every achievement tier is defined identically in SQL", () => {
    for (const a of ACHIEVEMENTS) {
      a.tiers.forEach((t, i) => {
        const row = `('${a.key}', ${i + 1}, '${a.metric}', ${t.target}::NUMERIC, ${t.rewardOvk}::NUMERIC, ${t.rewardExp})`;
        assert.ok(sql.includes(row), row);
      });
    }
  });

  it("claims are protected against double claiming", () => {
    assert.match(sql, /PRIMARY KEY \(user_id, reward_key, period\)/);
    assert.match(sql, /WHEN unique_violation THEN\s+RAISE EXCEPTION 'Награда уже получена'/);
  });
});

describe("claimable rewards", () => {
  const periods = { daily: "d:2026-12-07", weekly: "w:2026-50", monthly: "m:2026-12", all: "all" };
  const daily = MISSIONS.find((m) => m.cycle === "daily")!;
  const monthly = MISSIONS.find((m) => m.cycle === "monthly")!;
  const ach = ACHIEVEMENTS[0];

  const state = {
    periods,
    counters: [
      { period: periods.daily, counter: daily.counter, value: daily.target },
      { period: periods.monthly, counter: monthly.counter, value: monthly.target - 1 },
    ],
    claims: [] as { key: string; period: string }[],
    metrics: { [ach.metric]: ach.tiers[1].target },
  };

  it("lists completed unclaimed missions and the next achievement tier", () => {
    const list = getClaimables(state);
    const ids = list.map((c) => c.id);
    assert.ok(ids.includes(`mission:${daily.key}@${periods.daily}`));
    assert.ok(!ids.some((id) => id.startsWith(`mission:${monthly.key}@`)));
    assert.ok(ids.includes(`ach:${ach.key}:1@all`));
    const counts = countClaimables(list);
    assert.equal(counts.total, list.length);
    assert.ok(counts.daily >= 1);
    assert.equal(counts.monthly, list.filter((c) => c.tab === "monthly").length);
  });

  it("drops claimed rewards and advances achievement tiers", () => {
    const claimed = {
      ...state,
      claims: [
        { key: `mission:${daily.key}`, period: periods.daily },
        { key: `ach:${ach.key}:1`, period: "all" },
      ],
    };
    const ids = getClaimables(claimed).map((c) => c.id);
    assert.ok(!ids.includes(`mission:${daily.key}@${periods.daily}`));
    assert.ok(ids.includes(`ach:${ach.key}:2@all`));
    assert.ok(!ids.includes(`ach:${ach.key}:1@all`));
  });

  it("does not re-announce rewards that were already seen", () => {
    const list = getClaimables(state);
    const seen = new Set(list.map((c) => c.id));
    assert.equal(diffNewClaimables(list, seen).length, 0);
    seen.delete(list[0].id);
    assert.deepEqual(diffNewClaimables(list, seen).map((c) => c.id), [list[0].id]);
  });

  it("returns nothing without a snapshot", () => {
    assert.deepEqual(getClaimables(null), []);
    assert.equal(countClaimables([]).total, 0);
  });
});
