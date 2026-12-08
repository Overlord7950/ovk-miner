import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeStripLayout, dataUrlBytes, moveItem, removeItem } from "@/lib/pixel/frame-strip";
import { analyzeSpriteSheet, isExactStrip, parseFramesHint, stripFramesHint, withFramesHint, withStripHint } from "@/lib/pixel/sprite-sheet";
import { parseSprite } from "@/lib/admin/catalog";

describe("multi-frame upload", () => {
  it("packs frames of different sizes into equal bottom-aligned cells", () => {
    const layout = computeStripLayout([
      { width: 32, height: 40 },
      { width: 28, height: 36 },
      { width: 32, height: 40 },
    ]);
    assert.ok(layout);
    assert.equal(layout.cellWidth, 32);
    assert.equal(layout.cellHeight, 40);
    assert.equal(layout.stripWidth, 96);
    assert.deepEqual(layout.placements[1], { x: 34, y: 4, width: 28, height: 36 });
  });

  it("scales oversized frames down to the side limit", () => {
    const layout = computeStripLayout([{ width: 512, height: 1024 }, { width: 512, height: 1024 }], 256);
    assert.ok(layout);
    assert.equal(layout.cellHeight, 256);
    assert.equal(layout.cellWidth, 128);
  });

  it("rejects empty or broken frame lists", () => {
    assert.equal(computeStripLayout([]), null);
    assert.equal(computeStripLayout([{ width: 0, height: 10 }]), null);
  });

  it("reorders and removes frames", () => {
    assert.deepEqual(moveItem(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
    assert.deepEqual(moveItem(["a", "b"], 0, 5), ["a", "b"]);
    assert.deepEqual(removeItem(["a", "b", "c"], 1), ["a", "c"]);
  });

  it("measures data url size without the hint", () => {
    assert.equal(dataUrlBytes("data:image/png;base64,AAAA#strip=3"), 3);
    assert.equal(dataUrlBytes("https://x/a.png"), 0);
  });
});

describe("grouped animation hint", () => {
  const DATA = "data:image/png;base64,iVBORw0KGgo=";

  it("round-trips the exact strip marker and stays a valid sprite", () => {
    const tagged = withStripHint(DATA, 4);
    assert.equal(isExactStrip(tagged), true);
    assert.equal(parseFramesHint(tagged), 4);
    assert.equal(stripFramesHint(tagged), DATA);
    assert.equal(parseSprite(tagged).ok, true);
    assert.equal(isExactStrip(withFramesHint(tagged, 2)), false);
  });

  it("keeps old single sprites and sheets working", () => {
    assert.equal(withStripHint(DATA, 1), DATA);
    assert.equal(isExactStrip("https://x.io/a.png?frames=3"), false);
    assert.equal(parseFramesHint("https://x.io/a.png?frames=3"), 3);
  });

  it("slices an exact strip into equal cells keeping each frame position", () => {
    const w = 60;
    const h = 20;
    const data = new Uint8ClampedArray(w * h * 4);
    const dot = (x: number, y: number) => data.set([255, 255, 255, 255], (y * w + x) * 4);
    for (let y = 5; y < 15; y++) {
      dot(5, y);
      dot(29, y);
      dot(49, y);
    }
    const a = analyzeSpriteSheet(data, w, h, { hint: 3, exact: true });
    assert.equal(a.frames, 3);
    assert.equal(a.rects.length, 3);
    assert.deepEqual(a.rects.map((r) => r.x), [5, 25, 45]);
    assert.equal(a.outW, 5);
  });
});
