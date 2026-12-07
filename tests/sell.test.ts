import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MINER_SELL_RATIO, getMinerSellPrice } from "@/lib/game/economy";

const sql = readFileSync(new URL("../supabase/sell-miner-migration.sql", import.meta.url), "utf8");

describe("miner sell", () => {
  it("returns exactly half of the catalog price", () => {
    assert.equal(MINER_SELL_RATIO, 0.5);
    assert.equal(getMinerSellPrice(1), 0.5);
    assert.equal(getMinerSellPrice(4.045558), 2.022779);
    assert.equal(getMinerSellPrice(-5), 0);
    assert.equal(getMinerSellPrice(Number.NaN), 0);
  });

  it("sql function matches client ratio and locks rows", () => {
    assert.ok(sql.includes(`ROUND(v_price * ${MINER_SELL_RATIO}, 6)`));
    assert.match(sql, /auth\.uid\(\)/);
    assert.equal((sql.match(/FOR UPDATE/g) ?? []).length, 2);
    assert.match(sql, /um\.user_id = v_uid/);
    assert.match(sql, /IF NOT FOUND THEN\s+RAISE EXCEPTION 'Майнер не найден или уже продан'/);
    assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.sell_user_miner\(UUID\) TO authenticated/);
  });
});
