import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DECOR_KINDS } from "@/lib/game/decor";
import { MAX_DECOR_PERCENT } from "@/lib/game/economy";
import { MAX_RACKS, MAX_RACK_CAPACITY, MIN_RACK_CAPACITY } from "@/lib/game/placement";
import { validateDecorDraft, validateMinerDraft } from "@/lib/admin/catalog";

const read = (name: string) => readFileSync(new URL(`../supabase/${name}`, import.meta.url), "utf8");
const catalog = read("admin-catalog-migration.sql");
const racks = read("racks-decor-migration.sql");
const roomsSocial = read("rooms-social-migration.sql");
const progression = read("progression-migration.sql");

function assertIdempotent(sql: string) {
  for (const m of Array.from(sql.matchAll(/CREATE TABLE (?!IF NOT EXISTS)(public\.\w+)/g))) {
    const before = sql.slice(0, m.index);
    assert.ok(/to_regclass\('public\.\w+'\) IS NULL THEN\s*$/.test(before.slice(-80)), `unguarded ${m[1]}`);
  }
  for (const m of Array.from(sql.matchAll(/ADD COLUMN (?!IF NOT EXISTS)(\w+)/g))) {
    assert.ok(sql.slice(Math.max(0, m.index - 400), m.index).includes("IF NOT EXISTS ("), `unguarded column ${m[1]}`);
  }
  for (const m of Array.from(sql.matchAll(/CREATE POLICY "([^"]+)"\s+ON (public\.\w+)/g))) {
    const guarded = sql.includes(`DROP POLICY IF EXISTS "${m[1]}" ON ${m[2]}`) || /to_regclass/.test(sql.slice(Math.max(0, m.index - 900), m.index));
    assert.ok(guarded, `policy ${m[1]}`);
  }
  for (const m of Array.from(sql.matchAll(/ADD CONSTRAINT (\w+)/g))) {
    assert.ok(sql.includes(`DROP CONSTRAINT IF EXISTS ${m[1]}`), `constraint ${m[1]}`);
  }
  assert.doesNotMatch(sql, /CREATE FUNCTION /);
  assert.doesNotMatch(sql, /CREATE INDEX (?!IF NOT EXISTS)/);
}

describe("catalog and decor migrations", () => {
  it("are safe to run repeatedly", () => {
    assertIdempotent(catalog);
    assertIdempotent(racks);
  });

  it("catalog migration does not pre-create rack_count so the slot remap still runs", () => {
    assert.doesNotMatch(catalog, /rack_count/);
    assert.match(racks, /column_name = 'rack_count'/);
  });

  it("only seeds miner visibility once and never touches admin miners", () => {
    assert.match(racks, /WHERE id <= 100\s+AND NOT EXISTS \(SELECT 1 FROM public\.miners m WHERE m\.id <= 100 AND NOT m\.is_active\)/);
  });

  it("covers every column the admin creators write", () => {
    for (const col of ["rarity", "is_active", "image_url", "description"]) {
      assert.match(catalog, new RegExp(`public\.miners ADD COLUMN IF NOT EXISTS ${col}`));
    }
    for (const col of ["is_starter", "icon_key", "image_url", "description"]) {
      assert.match(catalog, new RegExp(`public\.generators ADD COLUMN IF NOT EXISTS ${col}`));
    }
    assert.match(catalog, /public\.decor_items ADD COLUMN IF NOT EXISTS image_url/);
    assert.match(catalog, /GRANT USAGE, SELECT ON SEQUENCE public\.rack_items_id_seq TO service_role/);
  });

  it("decor kinds, bonus cap and rack bounds match the frontend", () => {
    const kinds = roomsSocial.match(/kind IN \(([^)]+)\)/)?.[1].replace(/'/g, "").split(", ") ?? [];
    assert.deepEqual([...kinds].sort(), [...DECOR_KINDS].sort());
    assert.ok(racks.includes(`LEAST(COALESCE(SUM(di.bonus_percent), 0), ${MAX_DECOR_PERCENT})`));
    assert.match(catalog, new RegExp(`capacity BETWEEN ${MIN_RACK_CAPACITY} AND ${MAX_RACK_CAPACITY}`));
    assert.match(racks, new RegExp(`rack_count BETWEEN 1 AND ${MAX_RACKS}`));
  });

  it("offline earnings keep upgrade multipliers when progression is installed", () => {
    assert.match(racks, /to_regprocedure\('public\.player_rate\(uuid\)'\) IS NOT NULL/);
    assert.match(racks, /PERFORM sync_player_state\(v_uid\);\s+SELECT balance_ovk INTO v_balance/);
  });

  it("merge consumes the least upgraded copies and stays within the base line", () => {
    assert.match(progression, /ORDER BY um\.upgrade_level, um\.purchased_at/);
    assert.match(progression, /v_target > 100/);
  });

  it("admin limits fit the numeric columns", () => {
    const base = { number: "", name: "Xx", rarity: "common", powerWatts: "10", ovkPerMinute: "1", price: "1e14", sprite: "" };
    assert.equal(validateMinerDraft({ ...base, price: "1e13" }).ok, true);
    assert.equal(validateMinerDraft(base).ok, false);
    assert.equal(validateMinerDraft({ ...base, price: "1e13", ovkPerMinute: "1e12" }).ok, false);
    assert.equal(validateDecorDraft({ name: "Decor", kind: "rug", price: "1e13", bonus: "1", sprite: "" }).ok, true);
    assert.equal(validateDecorDraft({ name: "Decor", kind: "rug", price: "1e14", bonus: "1", sprite: "" }).ok, false);
  });
});
