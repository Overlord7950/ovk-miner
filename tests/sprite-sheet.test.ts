import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { detectSheetLayout, parseFramesHint, resolveSpriteUrl, sheetFrameIndex } from "../src/lib/pixel/sprite-sheet";

describe("sprite sheets", () => {
  it("keeps a square or tall image as a single frame", () => {
    assert.equal(detectSheetLayout(64, 64).frames, 1);
    assert.equal(detectSheetLayout(48, 56).frames, 1);
    assert.equal(detectSheetLayout(90, 64).frames, 1);
  });

  it("splits a horizontal strip of square frames", () => {
    assert.deepEqual(detectSheetLayout(256, 64), { frames: 4, frameWidth: 64, frameHeight: 64 });
    assert.deepEqual(detectSheetLayout(384, 48), { frames: 8, frameWidth: 48, frameHeight: 48 });
    assert.deepEqual(detectSheetLayout(128, 64), { frames: 2, frameWidth: 64, frameHeight: 64 });
  });

  it("prefers frames close to the expected aspect", () => {
    assert.equal(detectSheetLayout(192, 56, { expectedAspect: 0.85 }).frames, 4);
  });

  it("honours an explicit frame hint and the off mode", () => {
    assert.equal(detectSheetLayout(300, 50, { hint: 3 }).frames, 3);
    assert.equal(detectSheetLayout(300, 50, { hint: 3 }).frameWidth, 100);
    assert.equal(detectSheetLayout(256, 64, { mode: "off" }).frames, 1);
  });

  it("ignores invalid dimensions", () => {
    assert.equal(detectSheetLayout(0, 0).frames, 1);
    assert.equal(detectSheetLayout(Number.NaN, 10).frames, 1);
  });

  it("reads frame hints from the url", () => {
    assert.equal(parseFramesHint("/miners/mining-machine-custom_strip6.png"), 6);
    assert.equal(parseFramesHint("https://cdn.example/x.png?frames=4"), 4);
    assert.equal(parseFramesHint("/miners/x.png#frames=5"), 5);
    assert.equal(parseFramesHint("/miners/x.png"), null);
    assert.equal(parseFramesHint("data:image/png;base64,AAAA"), null);
  });

  it("normalises sprite urls", () => {
    assert.equal(resolveSpriteUrl("  "), null);
    assert.equal(resolveSpriteUrl(null), null);
    assert.equal(resolveSpriteUrl("/miners/a.png"), "/miners/a.png");
    assert.equal(resolveSpriteUrl("https://x.io/a.png"), "https://x.io/a.png");
    assert.equal(resolveSpriteUrl("miners/mining-machine-custom"), "/miners/mining-machine-custom.png");
    assert.equal(resolveSpriteUrl("mining-machine-custom.gif"), "/mining-machine-custom.gif");
    assert.equal(resolveSpriteUrl("../etc/passwd"), null);
    assert.equal(resolveSpriteUrl("javascript:alert(1)"), null);
    assert.equal(resolveSpriteUrl("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
  });

  it("wraps the frame index", () => {
    assert.equal(sheetFrameIndex(0, 4), 0);
    assert.equal(sheetFrameIndex(5, 4), 1);
    assert.equal(sheetFrameIndex(-1, 4), 3);
    assert.equal(sheetFrameIndex(7, 1), 0);
  });
});
