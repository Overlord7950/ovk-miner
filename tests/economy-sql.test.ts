import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SHOWCASE_MINER_IDS } from "../src/lib/game/showcase";
import {
  BOOST_COOLDOWN_MS,
  BOOST_DURATION_MS,
  BOOST_PERCENT,
  MINER_BUFFER_MINUTES,
  MINER_RELEASE_BASE_EXP,
} from "../src/lib/game/buffer";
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
    const state = fnBody("miner_buffer_state");
    assert.ok(state.includes(`INTERVAL '${BOOST_DURATION_MS / 60_000} minutes'`));
    assert.ok(state.includes(`${BOOST_PERCENT / 100} * v_overlap`));
    assert.ok(fnBody("miner_buffer_cap").includes(`* ${MINER_BUFFER_MINUTES}`));
    assert.ok(fnBody("miner_release_exp").includes(`ROUND(${MINER_RELEASE_BASE_EXP} *`));
    assert.ok(fnBody("office_buffer").includes("miner_buffer_state(p_user)"));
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

  it("collects every miner buffer and the legacy pool in claim_buffer", () => {
    const claim = fnBody("claim_buffer");
    assert.ok(claim.includes("lock_active_profile(v_uid)"));
    assert.ok(claim.includes("miner_buffer_state(v_uid)"));
    assert.ok(claim.includes("FLOOR((v_pool + v_miners) * 100000000) / 100000000"));
    assert.ok(claim.includes("buffer_ovk = 0"));
    assert.ok(claim.includes("LEAST(1, s.amount / s.cap)"));
  });

  it("releases a single owned miner atomically", () => {
    const release = fnBody("release_miner");
    assert.ok(release.includes("lock_active_profile(v_uid)"));
    assert.ok(release.includes("um.user_id = v_uid"));
    assert.ok(release.includes("FLOOR(COALESCE(v_amount, 0) * 100000000) / 100000000"));
    assert.ok(release.includes("LEAST(1, v_amount / v_cap)"));
    assert.ok(release.includes("grant_exp(v_uid, v_gain)"));
    assert.ok(sql.includes("GRANT EXECUTE ON FUNCTION public.release_miner(UUID) TO authenticated;"));
  });

  it("only mines into buffers of placed miners inside the capacity", () => {
    const state = fnBody("miner_buffer_state");
    assert.ok(state.includes("rec.slot < v_capacity"));
    assert.ok(state.includes("LEAST(48, GREATEST(0, COALESCE(p.office_slots, 6)))"));
    assert.ok(state.includes("rec.income * 0.5 * v_mult"));
    assert.ok(state.includes("LEAST(v_cap, v_buf + v_rate"));
  });

  it("keeps buffered OVK when a miner is deleted and migrates the old pool once", () => {
    const trigger = fnBody("settle_buffer_on_change");
    assert.ok(trigger.includes("buffer_ovk = GREATEST(0, COALESCE(buffer_ovk, 0)) + v_amount"));
    assert.ok(trigger.includes("DELETE FROM miner_buffers WHERE user_miner_id = OLD.id"));
    assert.ok(sql.includes("IF to_regclass('public.miner_buffers') IS NULL THEN"));
    assert.ok(sql.includes("ON public.miner_buffers FOR SELECT"));
  });

  it("restricts admin RPCs to the service role", () => {
    for (const sig of ["admin_set_progress(UUID, INTEGER, BIGINT)", "admin_reset_buffers(UUID, BOOLEAN)", "admin_grant_miner(UUID, INTEGER, INTEGER)"]) {
      assert.ok(sql.includes(`REVOKE ALL ON FUNCTION public.${sig} FROM PUBLIC, anon, authenticated;`), sig);
      assert.ok(sql.includes(`GRANT EXECUTE ON FUNCTION public.${sig} TO service_role;`), sig);
    }
  });
});
