import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getMergeOptions, MERGE_COUNT, MERGE_STEP } from "@/lib/game/merge";
import { getDecorBonusPercent, getEquippedDecor } from "@/lib/game/decor";
import {
  ARCADE_GAMES,
  MAX_BOOST_PER_RUN,
  formatCountdown,
  getNextBoostExpiry,
  getTotalBoostPercent,
  isArcadeGameKey,
  previewBoostPercent,
} from "@/lib/game/arcade";
import { MAX_BOOST_PERCENT, MAX_DECOR_PERCENT } from "@/lib/game/economy";
import { boost, catalog, decorItem, owned, userDecor } from "./fixtures";

describe("getMergeOptions", () => {
  const cat = catalog();

  it("offers a merge only for 3+ identical miners in inventory", () => {
    const inv = [
      owned(5, null), owned(5, null), owned(5, null),
      owned(7, null), owned(7, null), owned(7, 0), // один размещён — не считается
    ];
    const opts = getMergeOptions(inv, cat);
    assert.equal(opts.length, 1);
    assert.equal(opts[0].miner.id, 5);
    assert.equal(opts[0].target.id, 5 + MERGE_STEP);
    assert.equal(opts[0].count, MERGE_COUNT);
  });

  it("does not offer a merge past the last miner", () => {
    const inv = [owned(95, null), owned(95, null), owned(95, null)];
    assert.deepEqual(getMergeOptions(inv, cat), []);
  });

  it("sorts options by miner id", () => {
    const inv = [12, 12, 12, 3, 3, 3, 3].map((id) => owned(id, null));
    assert.deepEqual(getMergeOptions(inv, cat).map((o) => o.miner.id), [3, 12]);
  });

  // Слияние выгодно, но не ломает экономику (см. комментарий в merge.ts)
  it("merged miner is worth more than its inputs but costs more than 3 bought", () => {
    for (let id = 1; id <= 100 - MERGE_STEP; id++) {
      const src = cat[id - 1];
      const dst = cat[id - 1 + MERGE_STEP];
      assert.ok(dst.ovk_per_minute > MERGE_COUNT * src.ovk_per_minute, `income #${id}`);
      assert.ok(dst.price_ovk > MERGE_COUNT * src.price_ovk, `price #${id}`);
    }
  });
});

describe("decor bonus", () => {
  const cat = [
    decorItem("p1", "poster", 0.5),
    decorItem("p2", "poster", 2),
    decorItem("r1", "rug", 2),
    decorItem("n1", "neon", 2),
    decorItem("w1", "wall", 2),
    decorItem("f1", "floor", 2),
  ];

  it("ignores unequipped items", () => {
    assert.equal(getDecorBonusPercent([userDecor("p2", false), userDecor("r1", true)], cat), 2);
  });

  it("counts one item per kind", () => {
    const equipped = getEquippedDecor([userDecor("p1", true), userDecor("p2", true)], cat);
    assert.equal(Object.keys(equipped).length, 1);
  });

  it("caps the total at MAX_DECOR_PERCENT", () => {
    const all = ["p2", "r1", "n1", "w1", "f1"].map((k) => userDecor(k, true));
    assert.equal(getDecorBonusPercent(all, cat), MAX_DECOR_PERCENT);
  });

  it("ignores items missing from the catalog", () => {
    assert.equal(getDecorBonusPercent([userDecor("ghost", true)], cat), 0);
  });
});

describe("arcade", () => {
  it("recognises only known game keys", () => {
    assert.equal(isArcadeGameKey("stacker"), true);
    assert.equal(isArcadeGameKey("catcher"), true);
    assert.equal(isArcadeGameKey("toString"), false);
    assert.equal(isArcadeGameKey("unknown"), false);
  });

  it("previewBoostPercent scales with score and caps per run", () => {
    const { targetScore } = ARCADE_GAMES.stacker;
    assert.equal(previewBoostPercent("stacker", 0), 0);
    assert.equal(previewBoostPercent("stacker", -10), 0);
    assert.equal(previewBoostPercent("stacker", targetScore), MAX_BOOST_PER_RUN);
    assert.equal(previewBoostPercent("stacker", targetScore * 10), MAX_BOOST_PER_RUN);
    assert.equal(previewBoostPercent("catcher", 40), 2.5);
    // Округление до сотых, как ROUND(..., 2) в SQL
    assert.equal(previewBoostPercent("stacker", 1), 0.2);
    assert.equal(previewBoostPercent("catcher", 1), 0.06);
  });

  it("sums only active boosts and caps at MAX_BOOST_PERCENT", () => {
    const now = 1_000_000_000_000;
    const boosts = [boost(5, now + 1000), boost(5, now - 1), boost(3, now + 5000)];
    assert.equal(getTotalBoostPercent(boosts, now), 8);

    const many = Array.from({ length: 20 }, (_, i) => boost(5, now + 1000 + i));
    assert.equal(getTotalBoostPercent(many, now), MAX_BOOST_PERCENT);
  });

  it("getNextBoostExpiry returns time to the nearest active boost", () => {
    const now = 1_000_000_000_000;
    assert.equal(getNextBoostExpiry([], now), null);
    assert.equal(getNextBoostExpiry([boost(1, now - 5)], now), null);
    assert.equal(getNextBoostExpiry([boost(1, now + 9000), boost(1, now + 3000)], now), 3000);
  });

  it("formatCountdown renders HH:MM:SS and clamps negatives", () => {
    assert.equal(formatCountdown(0), "00:00:00");
    assert.equal(formatCountdown(-5000), "00:00:00");
    assert.equal(formatCountdown(3_723_999), "01:02:03");
    assert.equal(formatCountdown(24 * 3600 * 1000), "24:00:00");
  });

  // Игру на время нельзя пройти быстрее минимальной длительности,
  // а целевой счёт должен быть достижим в рамках серверного лимита скорости
  it("game configs are internally consistent", () => {
    for (const cfg of Object.values(ARCADE_GAMES)) {
      assert.ok(cfg.targetScore <= cfg.maxScore, `${cfg.key}: target <= max`);
      if (cfg.durationSeconds !== undefined) {
        assert.ok(cfg.durationSeconds >= cfg.minSeconds, `${cfg.key}: duration >= min`);
        assert.ok(cfg.durationSeconds * cfg.maxRate >= cfg.targetScore, `${cfg.key}: target reachable`);
      }
    }
  });
});
