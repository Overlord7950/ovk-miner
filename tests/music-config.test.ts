import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_MUSIC_CONFIG,
  MAX_CUSTOM_URL_LENGTH,
  parseMusicConfig,
  validateMusicConfigInput,
} from "@/lib/game/music-config";

describe("validateMusicConfigInput", () => {
  it("accepts built-in presets", () => {
    const r = validateMusicConfigInput("arcade", "");
    assert.deepEqual(r, { ok: true, config: { preset: "arcade", customUrl: "" } });
  });

  it("rejects unknown or non-string presets", () => {
    assert.equal(validateMusicConfigInput("rock", "").ok, false);
    assert.equal(validateMusicConfigInput(42, "").ok, false);
    assert.equal(validateMusicConfigInput(undefined, "").ok, false);
  });

  it("requires a valid http(s) URL for the custom preset", () => {
    assert.equal(validateMusicConfigInput("custom", "").ok, false);
    assert.equal(validateMusicConfigInput("custom", "   ").ok, false);
    assert.equal(validateMusicConfigInput("custom", "not a url").ok, false);
    assert.equal(validateMusicConfigInput("custom", "javascript:alert(1)").ok, false);
    assert.equal(validateMusicConfigInput("custom", "data:audio/mp3;base64,AAAA").ok, false);
    assert.equal(
      validateMusicConfigInput("custom", "https://a.com/" + "x".repeat(MAX_CUSTOM_URL_LENGTH)).ok,
      false
    );
  });

  it("trims and stores a valid custom URL", () => {
    const r = validateMusicConfigInput("custom", "  https://cdn.example.com/track.mp3 ");
    assert.deepEqual(r, {
      ok: true,
      config: { preset: "custom", customUrl: "https://cdn.example.com/track.mp3" },
    });
  });

  it("rejects non-string customUrl payloads", () => {
    assert.equal(validateMusicConfigInput("custom", { href: "https://x" }).ok, false);
  });

  it("drops an invalid URL for built-in presets instead of failing", () => {
    const r = validateMusicConfigInput("chiptune2", "javascript:alert(1)");
    assert.deepEqual(r, { ok: true, config: { preset: "chiptune2", customUrl: "" } });
  });
});

describe("parseMusicConfig", () => {
  it("returns defaults for empty or malformed values", () => {
    assert.deepEqual(parseMusicConfig(null), DEFAULT_MUSIC_CONFIG);
    assert.deepEqual(parseMusicConfig("{oops"), DEFAULT_MUSIC_CONFIG);
    assert.deepEqual(parseMusicConfig("null"), DEFAULT_MUSIC_CONFIG);
  });

  it("repairs individual bad fields", () => {
    assert.deepEqual(parseMusicConfig('{"preset":"rock","customUrl":5}'), DEFAULT_MUSIC_CONFIG);
    assert.deepEqual(parseMusicConfig('{"preset":"ambient"}'), { preset: "ambient", customUrl: "" });
  });

  it("round-trips a validated config", () => {
    const r = validateMusicConfigInput("custom", "https://x.com/a.ogg");
    assert.ok(r.ok);
    if (r.ok) assert.deepEqual(parseMusicConfig(JSON.stringify(r.config)), r.config);
  });
});
