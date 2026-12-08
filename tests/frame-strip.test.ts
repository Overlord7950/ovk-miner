import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeStripLayout, dataUrlBytes, moveItem, removeItem } from "@/lib/pixel/frame-strip";
import { analyzeSpriteSheet, isExactStrip, parseFramesHint, parseStripColumns, stripFramesHint, withFramesHint, withStripHint } from "@/lib/pixel/sprite-sheet";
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

describe("any number of frames", () => {
  it("wraps many large frames into a grid within canvas limits", () => {
    const layout = computeStripLayout(Array.from({ length: 60 }, () => ({ width: 256, height: 256 })));
    assert.ok(layout);
    assert.equal(layout.placements.length, 60);
    assert.ok(layout.rows > 1);
    assert.ok(layout.stripWidth <= 8192 && layout.stripHeight <= 8192);
    assert.ok(layout.stripWidth * layout.stripHeight <= 7_500_000);
    assert.equal(layout.columns * layout.rows >= 60, true);
  });

  it("keeps hundreds of frames without dropping any", () => {
    const layout = computeStripLayout(Array.from({ length: 500 }, () => ({ width: 64, height: 64 })));
    assert.ok(layout);
    assert.equal(layout.placements.length, 500);
    const last = layout.placements[499];
    assert.ok(last.x + last.width <= layout.stripWidth && last.y + last.height <= layout.stripHeight);
  });

  it("parses and writes large frame counts and grid columns", () => {
    const DATA = "data:image/png;base64,iVBORw0KGgo=";
    const tagged = withStripHint(DATA, 120, 32);
    assert.equal(tagged, `${DATA}#strip=120:32`);
    assert.equal(parseFramesHint(tagged), 120);
    assert.equal(parseStripColumns(tagged), 32);
    assert.equal(parseSprite(tagged).ok, true);
    assert.equal(parseFramesHint("https://x.io/a.png?frames=75"), 75);
    assert.equal(withFramesHint(tagged, 40), `${DATA}#frames=40`);
  });

  it("slices a grid strip row by row", () => {
    const w = 40;
    const h = 20;
    const data = new Uint8ClampedArray(w * h * 4).fill(255);
    const a = analyzeSpriteSheet(data, w, h, { hint: 7, exact: true, columns: 4 });
    assert.equal(a.frames, 7);
    assert.deepEqual(a.rects.map((r) => [r.x, r.y]), [[0, 0], [10, 0], [20, 0], [30, 0], [0, 10], [10, 10], [20, 10]]);
    assert.equal(a.outW, 10);
    assert.equal(a.outH, 10);
  });
});
