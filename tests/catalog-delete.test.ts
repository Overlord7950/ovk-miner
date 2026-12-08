import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getCatalogDeletePolicy, validateCatalogId } from "@/lib/admin/tools";

const sql = readFileSync(join(process.cwd(), "supabase", "catalog-delete-migration.sql"), "utf8");

describe("catalog delete policy", () => {
  it("protects the starter miner completely", () => {
    const p = getCatalogDeletePolicy("miners", 1);
    assert.equal(p.canDelete, false);
    assert.equal(p.canHide, false);
  });

  it("lets base miners only be taken off sale", () => {
    const p = getCatalogDeletePolicy("miners", "57");
    assert.equal(p.canDelete, false);
    assert.equal(p.canHide, true);
  });

  it("allows deleting custom miners #101+", () => {
    const p = getCatalogDeletePolicy("miners", 101);
    assert.equal(p.canDelete, true);
    assert.equal(p.reason, null);
  });

  it("protects starter generators but not others", () => {
    assert.equal(getCatalogDeletePolicy("generators", 1, true).canDelete, false);
    assert.equal(getCatalogDeletePolicy("generators", 3, false).canDelete, true);
  });

  it("allows decor and racks", () => {
    assert.equal(getCatalogDeletePolicy("decor", "neon_pink").canDelete, true);
    assert.equal(getCatalogDeletePolicy("racks", 2).canDelete, true);
  });

  it("validates ids before any query", () => {
    assert.equal(validateCatalogId("miners", "abc").ok, false);
    assert.equal(validateCatalogId("decor", "bad key;drop").ok, false);
    assert.equal(validateCatalogId("decor", "neon_pink").ok, true);
  });
});

describe("catalog delete migration", () => {
  it("keeps delete and usage functions for service_role only", () => {
    assert.match(sql, /REVOKE ALL ON FUNCTION public\.admin_delete_catalog_item\(TEXT, TEXT, BOOLEAN\) FROM PUBLIC, anon, authenticated;/);
    assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.admin_delete_catalog_item\(TEXT, TEXT, BOOLEAN\) TO service_role;/);
    assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.admin_catalog_usage\(TEXT, TEXT\) TO service_role;/);
    assert.doesNotMatch(sql, /admin_delete_catalog_item\(TEXT, TEXT, BOOLEAN\) TO authenticated/);
  });

  it("refuses in-use items unless forced and guards base and starter items", () => {
    assert.match(sql, /IF v_items > 0 AND NOT COALESCE\(p_force, false\) THEN/);
    assert.match(sql, /IF v_id <= 100 THEN/);
    assert.match(sql, /IF v_starter THEN/);
  });

  it("blocks buying hidden generators, decor and racks", () => {
    assert.match(sql, /CREATE TRIGGER block_inactive_generators/);
    assert.match(sql, /CREATE TRIGGER block_inactive_decor/);
    assert.match(sql, /CREATE TRIGGER block_inactive_rack/);
  });

  it("has no comments", () => {
    assert.doesNotMatch(sql, /^\s*--/m);
    assert.doesNotMatch(sql, /\/\*/);
  });
});
