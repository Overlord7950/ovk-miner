import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkSupabaseKey, checkSupabaseUrl } from "@/lib/supabase/env";
import {
  RPC_SOURCES,
  SUPABASE_MIGRATION_ORDER,
  TABLE_SOURCES,
  describeSupabaseError,
  migrationHintFor,
} from "@/lib/supabase/schema";

const root = fileURLToPath(new URL("..", import.meta.url));
const sqlDir = join(root, "supabase");
const readSql = (name: string) => readFileSync(join(sqlDir, name), "utf8");

function jwt(role: string): string {
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${enc({ alg: "HS256", typ: "JWT" })}.${enc({ role, ref: "abcd" })}.signature`;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

describe("supabase env validation", () => {
  it("accepts real project urls and trims trailing slashes", () => {
    assert.deepEqual(checkSupabaseUrl("https://abcd.supabase.co/"), { url: "https://abcd.supabase.co", problem: null });
    assert.equal(checkSupabaseUrl("http://127.0.0.1:54321").problem, null);
    assert.equal(checkSupabaseUrl(" \"https://db.example.org\" ").problem, null);
  });

  it("rejects missing, template and malformed urls", () => {
    assert.match(checkSupabaseUrl("").problem ?? "", /не задан/);
    assert.match(checkSupabaseUrl("https://your-project-id.supabase.co").problem ?? "", /шаблонное/);
    assert.match(checkSupabaseUrl("abcd.supabase.co").problem ?? "", /корректным URL/);
    assert.match(checkSupabaseUrl("http://abcd.supabase.co").problem ?? "", /https/);
    assert.match(checkSupabaseUrl("https://abcd.supabase.co/rest/v1").problem ?? "", /без пути/);
  });

  it("accepts both legacy JWT and new publishable/secret keys", () => {
    assert.equal(checkSupabaseKey("sb_publishable_AbC123", "public").problem, null);
    assert.equal(checkSupabaseKey(jwt("anon"), "public").problem, null);
    assert.equal(checkSupabaseKey("sb_secret_AbC123", "service").problem, null);
    assert.equal(checkSupabaseKey(jwt("service_role"), "service").problem, null);
  });

  it("refuses secret keys in the browser and public keys on the server", () => {
    assert.match(checkSupabaseKey("sb_secret_AbC123", "public").problem ?? "", /секретный/);
    assert.match(checkSupabaseKey(jwt("service_role"), "public").problem ?? "", /service_role/);
    assert.match(checkSupabaseKey("sb_publishable_AbC123", "service").problem ?? "", /публичный/);
    assert.match(checkSupabaseKey(jwt("anon"), "service").problem ?? "", /anon/);
  });

  it("rejects template and garbage keys", () => {
    assert.match(checkSupabaseKey("your-anon-key-here", "public").problem ?? "", /шаблонное/);
    assert.match(checkSupabaseKey("your-service-role-key-here", "service").problem ?? "", /шаблонное/);
    assert.match(checkSupabaseKey("not-a-key", "public").problem ?? "", /формат/);
    assert.match(checkSupabaseKey(undefined, "public").problem ?? "", /не задан/);
  });

  it("env template lists every variable the app reads", () => {
    const template = readFileSync(join(root, ".env.local.example"), "utf8");
    const used = new Set<string>();
    for (const file of [...sourceFiles(join(root, "src")), join(root, "middleware.ts")]) {
      for (const m of Array.from(readFileSync(file, "utf8").matchAll(/process\.env\.([A-Z0-9_]+)/g))) used.add(m[1]);
    }
    used.delete("NODE_ENV");
    for (const name of Array.from(used)) assert.match(template, new RegExp(`^#?\\s*${name}=`, "m"), name);
  });
});

describe("supabase schema map", () => {
  it("lists every SQL file exactly once, schema first and economy hardening last", () => {
    const files = readdirSync(sqlDir).filter((f) => f.endsWith(".sql")).sort();
    assert.deepEqual([...SUPABASE_MIGRATION_ORDER].sort(), files);
    assert.equal(SUPABASE_MIGRATION_ORDER[0], "schema.sql");
    assert.equal(SUPABASE_MIGRATION_ORDER[SUPABASE_MIGRATION_ORDER.length - 1], "economy-hardening-migration.sql");
  });

  it("points every table and rpc at a file that defines it", () => {
    for (const [table, file] of Object.entries(TABLE_SOURCES)) {
      assert.ok(existsSync(join(sqlDir, file)), file);
      assert.match(readSql(file), new RegExp(`CREATE TABLE[^(]*public\\.${table}\\s*\\(`, "i"), `${table} in ${file}`);
    }
    for (const [rpc, file] of Object.entries(RPC_SOURCES)) {
      assert.match(readSql(file), new RegExp(`FUNCTION\\s+public\\.${rpc}\\s*\\(`, "i"), `${rpc} in ${file}`);
    }
  });

  it("covers every table and rpc the app calls", () => {
    const code = sourceFiles(join(root, "src")).map((f) => readFileSync(f, "utf8")).join("\n");
    for (const m of Array.from(code.matchAll(/\.from\(\s*"([a-z_]+)"\s*\)/g))) assert.ok(m[1] in TABLE_SOURCES, `table ${m[1]}`);
    for (const m of Array.from(code.matchAll(/\.rpc\(\s*"([a-z_0-9]+)"/g))) assert.ok(m[1] in RPC_SOURCES, `rpc ${m[1]}`);
  });

  it("keeps music_config seeded in game settings", () => {
    assert.match(readSql("game-settings-migration.sql"), /'music_config'/);
  });

  it("turns schema errors into migration hints", () => {
    assert.match(
      migrationHintFor({ code: "PGRST205", message: "Could not find the table 'public.user_generators' in the schema cache" }) ?? "",
      /admin-catalog-migration\.sql/,
    );
    assert.match(
      migrationHintFor({ code: "PGRST202", message: "Could not find the function public.claim_buffer(p_user_id) in the schema cache" }) ?? "",
      /economy-hardening-migration\.sql/,
    );
    assert.match(migrationHintFor({ code: "42703", message: "column profiles.buffer_ovk does not exist" }) ?? "", /колонки/);
    assert.equal(migrationHintFor({ code: "P0001", message: "Недостаточно OVK" }), null);
    assert.match(describeSupabaseError({ code: "PGRST301", message: "JWT expired" }, "Профиль"), /NEXT_PUBLIC_SUPABASE_ANON_KEY/);
    assert.match(describeSupabaseError({ message: "Invalid API key" }, "Каталог"), /ключ/);
  });
});
