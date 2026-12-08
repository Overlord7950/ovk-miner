import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  analyzeSpriteSheet,
  detectFramesFromPixels,
  detectSheetLayout,
  findContentCrop,
  parseFramesHint,
  resolveSpriteUrl,
  sheetFrameIndex,
} from "../src/lib/pixel/sprite-sheet";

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

function makeSheet(frames: number, fw: number, fh: number, paint: (frame: number, x: number, y: number) => [number, number, number, number] | null) {
  const width = frames * fw;
  const data = new Uint8ClampedArray(width * fh * 4);
  for (let k = 0; k < frames; k++) {
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const px = paint(k, x, y);
        if (!px) continue;
        const i = (y * width + k * fw + x) * 4;
        data[i] = px[0];
        data[i + 1] = px[1];
        data[i + 2] = px[2];
        data[i + 3] = px[3];
      }
    }
  }
  return { data, width, height: fh };
}

function miner(frame: number, x: number, y: number): [number, number, number, number] | null {
  if (x < 3 || x > 20 || y < 6 || y > 31) return null;
  if (y < 10) return [200, 60, 90, 255];
  if (x === 3 || x === 20 || y === 31) return [20, 20, 30, 255];
  const fan = (x + y + frame * 2) % 5 === 0;
  return fan ? [60, 220, 255, 255] : [90, 100, 130, 255];
}

describe("sprite sheet pixel analysis", () => {
  it("finds non-square frames that the aspect guess got wrong", () => {
    const sheet = makeSheet(4, 24, 32, miner);
    assert.equal(detectSheetLayout(sheet.width, sheet.height).frames === 4, false);
    assert.equal(detectFramesFromPixels(sheet.data, sheet.width, sheet.height), 4);
  });

  it("does not pick a half frame or a misaligned count", () => {
    const sheet = makeSheet(6, 24, 32, miner);
    assert.equal(detectFramesFromPixels(sheet.data, sheet.width, sheet.height), 6);
  });

  it("keeps a wide static picture as one frame", () => {
    const sheet = makeSheet(1, 96, 32, (_k, x, y) => {
      const dx = (x - 40) / 38;
      const dy = (y - 18) / 13;
      if (dx * dx + dy * dy > 1) return null;
      return x < 40 ? [240, 80, 60, 255] : [40, 90 + y * 4, 230, 255];
    });
    assert.equal(detectFramesFromPixels(sheet.data, sheet.width, sheet.height), 1);
  });

  it("treats a fully transparent image as one frame", () => {
    const sheet = makeSheet(4, 24, 32, () => null);
    assert.equal(detectFramesFromPixels(sheet.data, sheet.width, sheet.height), 1);
  });

  it("crops transparent margins with one box shared by all frames", () => {
    const sheet = makeSheet(4, 24, 32, miner);
    assert.deepEqual(findContentCrop(sheet.data, sheet.width, sheet.height, 4), { x: 3, y: 6, w: 18, h: 26 });
  });

  it("combines detection and crop, and lets a url hint win", () => {
    const sheet = makeSheet(4, 24, 32, miner);
    const auto = analyzeSpriteSheet(sheet.data, sheet.width, sheet.height);
    assert.equal(auto.frames, 4);
    assert.equal(auto.frameWidth, 24);
    assert.equal(auto.crop.w, 18);
    const hinted = analyzeSpriteSheet(sheet.data, sheet.width, sheet.height, { hint: 2 });
    assert.equal(hinted.frames, 2);
    const off = analyzeSpriteSheet(null, sheet.width, sheet.height, { mode: "off" });
    assert.equal(off.frames, 1);
    assert.deepEqual(off.crop, { x: 0, y: 0, w: 96, h: 32 });
  });
});
