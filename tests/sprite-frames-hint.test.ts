import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseSprite } from "@/lib/admin/catalog";
import { analyzeSpriteSheet, parseFramesHint, spriteLoadUrl, stripFramesHint, withFramesHint } from "@/lib/pixel/sprite-sheet";

const DATA = "data:image/png;base64,iVBORw0KGgo=";

describe("explicit frame count for custom sprites", () => {
  it("reads and writes the hint on uploaded files", () => {
    const tagged = withFramesHint(DATA, 4);
    assert.equal(tagged, `${DATA}#frames=4`);
    assert.equal(parseFramesHint(tagged), 4);
    assert.equal(parseFramesHint(DATA), null);
    assert.equal(spriteLoadUrl(tagged), DATA);
    assert.equal(parseSprite(tagged).ok, true);
  });

  it("replaces an older hint and clears it for auto", () => {
    assert.equal(withFramesHint("https://x.io/a.png?frames=3", 5), "https://x.io/a.png#frames=5");
    assert.equal(withFramesHint("https://x.io/a.png?v=2&frames=3", null), "https://x.io/a.png?v=2");
    assert.equal(stripFramesHint("/miners/a.png#frames=2"), "/miners/a.png");
    assert.equal(parseSprite("/miners/a.png#frames=6").ok, true);
  });

  it("forces one frame when the hint is 1", () => {
    const data = new Uint8ClampedArray(64 * 16 * 4).fill(255);
    assert.equal(analyzeSpriteSheet(data, 64, 16, { hint: 1 }).frames, 1);
  });

  it("uses the hinted count even for tall frames in a square image", () => {
    const w = 60;
    const h = 60;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let k = 0; k < 3; k++) {
      for (let y = 4; y < 56; y++) {
        for (let x = k * 20 + 3; x < k * 20 + 17; x++) data.set([40 + k * 50, 120, 200, 255], (y * w + x) * 4);
      }
    }
    const a = analyzeSpriteSheet(data, w, h, { hint: 3 });
    assert.equal(a.frames, 3);
    assert.equal(a.outW, 14);
    assert.equal(a.rects.length, 3);
  });
});
