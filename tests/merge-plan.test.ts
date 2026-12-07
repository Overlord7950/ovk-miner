import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getMergePlan, MERGE_COUNT, MERGE_DONORS } from "@/lib/game/merge";
import { catalog, owned } from "./fixtures";

const sql = readFileSync(new URL("../supabase/progression-migration.sql", import.meta.url), "utf8");
const cat = catalog(100);

function copy(minerId: number, slot: number | null, id: string, level = 0, purchased = "2026-01-01T00:00:00Z") {
  return { ...owned(minerId, slot, id), upgrade_level: level, purchased_at: purchased };
}

describe("merge plan", () => {
  it("counts only compatible copies and never the selected miner", () => {
    const main = copy(5, 0, "main");
    const list = [main, copy(5, null, "a"), copy(6, null, "other"), { ...copy(5, null, "foreign"), user_id: "someone-else" }];
    const plan = getMergePlan(main, list, cat);
    assert.equal(plan.candidates.length, 1);
    assert.equal(plan.have, 2);
    assert.equal(plan.missing, 1);
    assert.equal(plan.ready, false);
    assert.ok(!plan.candidates.some((c) => c.id === "main"));
  });

  it("skips blocked records and copies whose model is missing from the catalog", () => {
    const main = copy(5, 0, "main");
    const plan = getMergePlan(main, [main, copy(5, null, "a"), copy(5, null, "busy")], cat, new Set(["busy"]));
    assert.deepEqual(plan.candidates.map((c) => c.id), ["a"]);
    const unknown = copy(150, 0, "x");
    assert.equal(getMergePlan(unknown, [unknown, copy(150, null, "y"), copy(150, null, "z")], cat).ready, false);
  });

  it("prefers unupgraded inventory donors, then slots, then upgraded copies", () => {
    const main = copy(5, 0, "main", 2);
    const list = [
      main,
      copy(5, 3, "slot0", 0, "2025-01-01T00:00:00Z"),
      copy(5, null, "inv2", 2),
      copy(5, null, "inv0", 0, "2026-02-01T00:00:00Z"),
    ];
    const plan = getMergePlan(main, list, cat);
    assert.equal(plan.ready, true);
    assert.equal(plan.donors.length, MERGE_DONORS);
    assert.deepEqual(plan.donors.map((d) => d.id), ["inv0", "slot0"]);
    assert.equal(plan.have, MERGE_COUNT);
    assert.equal(plan.inventoryCount, 2);
    assert.equal(plan.placedCount, 1);
  });

  it("has no target past the base line", () => {
    const main = copy(95, 0, "main");
    const plan = getMergePlan(main, [main, copy(95, null, "a"), copy(95, null, "b")], cat);
    assert.equal(plan.target, null);
    assert.equal(plan.ready, false);
  });
});

describe("merge_into_miner RPC", () => {
  const fn = sql.slice(sql.indexOf("FUNCTION public.merge_into_miner"), sql.indexOf("$$ LANGUAGE", sql.indexOf("FUNCTION public.merge_into_miner")));

  it("validates owner, miner_id, donor count and distinct ids atomically", () => {
    assert.match(fn, /PERFORM public\.lock_active_profile\(v_uid\)/);
    assert.match(fn, /array_length\(p_donor_ids, 1\), 0\) <> 2/);
    assert.match(fn, /p_donor_ids\[1\] = p_donor_ids\[2\]/);
    assert.match(fn, /p_main_id = ANY\(p_donor_ids\)/);
    assert.match(fn, /um\.id = p_main_id AND um\.user_id = v_uid\s+FOR UPDATE/);
    assert.match(fn, /AND um\.miner_id = v_miner_id\s+FOR UPDATE/);
    assert.match(fn, /GET DIAGNOSTICS v_count = ROW_COUNT;\s+IF v_count <> 2/);
    assert.match(fn, /SET miner_id = v_target, upgrade_level = 0/);
    assert.match(fn, /bump_counter\(v_uid, 'merge', 1\)/);
  });

  it("clients cannot rewrite miner_id directly", () => {
    assert.match(sql, /NEW\.miner_id := OLD\.miner_id;/);
    assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.merge_into_miner\(UUID, UUID\[\]\) TO authenticated/);
  });
});
