import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SHOWCASE_MINER_IDS } from "../src/lib/game/showcase";
import { BOOST_COOLDOWN_MS, BOOST_DURATION_MS, BOOST_PERCENT, BUFFER_CAP_MINUTES } from "../src/lib/game/buffer";
import { DEFICIT_INCOME_FACTOR, getGeneratorSlotUpgradeCost } from "../src/lib/game/economy";

const sql = readFileSync(join(process.cwd(), "supabase", "economy-hardening-migration.sql"), "utf8");

function fnBody(name: string): string {
  const start = sql.indexOf(`FUNCTION public.${name}(`);
  assert.ok(start >= 0, `missing function ${name}`);
  const end = sql.indexOf("$$ LANGUAGE", start);
  return sql.slice(start, end);
}

describe("economy hardening migration", () => {
  it("defines every atomic RPC used by server actions", () => {
    for (const name of ["get_office_state", "claim_buffer", "activate_boost", "buy_miner", "buy_generator", "unlock_gen_slot", "unlock_room", "buy_rack"]) {
      assert.ok(sql.includes(`FUNCTION public.${name}(`), name);
    }
  });

  it("locks the profile row in every balance-changing RPC", () => {
    for (const name of ["claim_buffer", "activate_boost", "buy_miner", "buy_generator", "unlock_gen_slot", "unlock_room"]) {
      assert.ok(fnBody(name).includes("lock_active_profile(v_uid)"), name);
    }
  });

  it("applies the deficit penalty server side", () => {
    assert.equal(DEFICIT_INCOME_FACTOR, 0.5);
    assert.ok(fnBody("player_rate").includes("rec.income * 0.5"));
    assert.ok(fnBody("player_rate").includes("BETWEEN 1 AND v_gen_slots"));
  });

  it("keeps buffer and boost constants in sync with the client", () => {
    const buffer = fnBody("office_buffer");
    assert.ok(buffer.includes(`v_rate * ${BUFFER_CAP_MINUTES}`));
    assert.ok(buffer.includes(`INTERVAL '${BOOST_DURATION_MS / 60_000} minutes'`));
    assert.ok(buffer.includes(`${BOOST_PERCENT / 100} * v_overlap`));
    const boost = fnBody("activate_boost");
    assert.ok(boost.includes(`INTERVAL '${BOOST_DURATION_MS / 60_000} minutes'`));
    assert.ok(boost.includes(`INTERVAL '${BOOST_COOLDOWN_MS / 60_000} minutes'`));
  });

  it("only sells showcase miners through buy_miner", () => {
    const body = fnBody("buy_miner");
    const listed = body.slice(body.indexOf("IN (") + 4, body.indexOf(")", body.indexOf("IN (")));
    const ids = new Set(listed.split(",").map((v) => Number(v.trim())).filter((n) => n > 0));
    assert.deepEqual(Array.from(ids).sort((a, b) => a - b), Array.from(SHOWCASE_MINER_IDS).sort((a, b) => a - b));
    assert.ok(body.includes("m.id >= 101"));
  });

  it("prices generator slots like the client", () => {
    assert.ok(fnBody("unlock_gen_slot").includes("100 * POWER(2.5::NUMERIC, GREATEST(0, v_slots - 1))"));
    assert.equal(getGeneratorSlotUpgradeCost(1), 100);
  });

  it("guards client writes to the economy", () => {
    const guard = fnBody("protect_profile_economy");
    assert.ok(guard.includes("NEW.balance_ovk > OLD.balance_ovk"));
    for (const col of ["buffer_ovk", "boost_until", "boost_ready_at", "unlocked_gen_slots", "office_slots", "room_2_unlocked", "role", "is_banned"]) {
      assert.ok(guard.includes(`NEW.${col} := OLD.${col}`), col);
    }
    assert.ok(sql.includes("REVOKE ALL ON FUNCTION public.record_earnings(NUMERIC, BOOLEAN) FROM PUBLIC, anon, authenticated"));
    assert.ok(sql.includes("CHECK (buffer_ovk >= 0)"));
    assert.ok(sql.includes("CHECK (unlocked_gen_slots BETWEEN 1 AND 4)"));
  });

  it("stops crediting offline earnings directly", () => {
    assert.ok(fnBody("calculate_offline_earnings").includes("RETURN 0"));
    const sync = fnBody("sync_player_state");
    assert.ok(sync.includes("FOR UPDATE"));
    assert.ok(!sync.includes("balance_ovk = balance_ovk +"));
  });

  it("settles the buffer whenever the rig changes", () => {
    for (const trg of ["settle_buffer_miners", "settle_buffer_generators", "settle_buffer_decor"]) {
      assert.ok(sql.includes(`CREATE TRIGGER ${trg}`), trg);
    }
    assert.ok(fnBody("settle_buffer_on_change").includes("pg_trigger_depth() <= 1"));
  });

  it("rate-limits claim exp", () => {
    const claim = fnBody("claim_buffer");
    assert.ok(claim.includes("INTERVAL '30 seconds'"));
    assert.ok(claim.includes("buffer_ovk = 0"));
    assert.ok(claim.includes("LEAST(500"));
  });

  it("averages claim tier only over miners that actually mine", () => {
    const claim = fnBody("claim_buffer");
    assert.ok(claim.includes("um.slot_index < v_capacity"));
    assert.ok(claim.includes("LEAST(48, GREATEST(0, COALESCE(p.office_slots, 6)))"));
    assert.ok(claim.includes("FLOOR(COALESCE(v_amount, 0) * 100000000) / 100000000"));
  });
});
