// Контракт клиент ↔ сервер: константы в src/lib/game/* ДОЛЖНЫ совпадать
// с SQL-функциями в supabase/night-cycle-migration.sql. Если правите одно —
// правьте и другое, иначе клиент будет показывать не тот доход/буст.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ARCADE_GAMES, MAX_BOOST_PER_RUN } from "@/lib/game/arcade";
import { MERGE_COUNT, MERGE_STEP } from "@/lib/game/merge";
import { MAX_BOOST_PERCENT, MAX_DECOR_PERCENT } from "@/lib/game/economy";
import { DECOR_KINDS } from "@/lib/game/decor";

const sql = readFileSync(
  new URL("../supabase/night-cycle-migration.sql", import.meta.url),
  "utf8"
);

function match(re: RegExp, what: string): RegExpMatchArray {
  const m = sql.match(re);
  assert.ok(m, `pattern for ${what} not found in migration`);
  return m;
}

describe("night-cycle-migration.sql contract", () => {
  it("arcade_config matches ARCADE_GAMES", () => {
    for (const cfg of Object.values(ARCADE_GAMES)) {
      const m = match(
        new RegExp(
          `p_game = '${cfg.key}' THEN\\s*max_score := (\\d+); max_rate := ([\\d.]+); ` +
            `min_seconds := ([\\d.]+); target_score := (\\d+);`
        ),
        `arcade_config(${cfg.key})`
      );
      assert.deepEqual(
        [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])],
        [cfg.maxScore, cfg.maxRate, cfg.minSeconds, cfg.targetScore],
        cfg.key
      );
    }
  });

  it("arcade_finish uses the same per-run and total boost caps", () => {
    const perRun = match(/v_cfg\.target_score, 1\) \* (\d+), 2\)/, "per-run boost");
    assert.equal(Number(perRun[1]), MAX_BOOST_PER_RUN);

    const total = match(/GREATEST\(0, (\d+) - v_active\)/, "total boost cap");
    assert.equal(Number(total[1]), MAX_BOOST_PERCENT);

    const duration = match(/NOW\(\) \+ INTERVAL '(\d+) hours'/, "boost duration");
    assert.equal(Number(duration[1]), 24);
  });

  it("merge_miners uses the same step and count", () => {
    const step = match(/v_target INTEGER := p_miner_id \+ (\d+);/, "merge step");
    assert.equal(Number(step[1]), MERGE_STEP);

    const limit = match(/ORDER BY um\.purchased_at\s+LIMIT (\d+)/, "merge limit");
    assert.equal(Number(limit[1]), MERGE_COUNT);

    const check = match(/array_length\(v_ids, 1\), 0\) < (\d+)/, "merge count check");
    assert.equal(Number(check[1]), MERGE_COUNT);
  });

  it("decor kinds and bonus cap match", () => {
    const kinds = match(/kind IN \(([^)]+)\)/, "decor kinds");
    const sqlKinds = kinds[1].split(",").map((s) => s.trim().replace(/'/g, ""));
    assert.deepEqual([...sqlKinds].sort(), [...DECOR_KINDS].sort());

    const cap = match(/LEAST\(COALESCE\(SUM\(di\.bonus_percent\), 0\), (\d+)\)/, "decor cap");
    assert.equal(Number(cap[1]), MAX_DECOR_PERCENT);
  });

  it("offline earnings keep 50% efficiency and a 24h cap", () => {
    match(/\/ 60, 1440\)\)/, "1440 minute cap");
    match(/RETURN v_base \* v_effective_minutes \* 0\.5;/, "50% offline efficiency");
    // Офлайн-буст ограничен той же долей, что и онлайн (+50%)
    match(new RegExp(`v_minutes \\* ${MAX_BOOST_PERCENT / 100}\\)`), "offline boost cap");
  });
});
