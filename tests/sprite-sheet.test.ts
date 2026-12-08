import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  analyzeSpriteSheet,
  buildContentMask,
  prepareSprite,
  detectFramesFromGaps,
  detectFramesFromPixels,
  frameStart,
  ratioFrames,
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

function stripWithGaps(frames: number, width: number, height: number, paint: (frame: number, x: number, y: number) => boolean) {
  const data = new Uint8ClampedArray(width * height * 4);
  const stride = width / frames;
  for (let k = 0; k < frames; k++) {
    const x0 = Math.round(k * stride);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < Math.floor(stride); x++) {
        if (!paint(k, x, y)) continue;
        const i = (y * width + x0 + x) * 4;
        data[i] = 120 + k * 30;
        data[i + 1] = 200 - k * 40;
        data[i + 2] = 80;
        data[i + 3] = 255;
      }
    }
  }
  return data;
}

describe("multi-frame sheets play one frame at a time", () => {
  it("splits frames by transparent gaps even when the width is not divisible", () => {
    const data = stripWithGaps(4, 98, 32, (_k, x, y) => x >= 2 && x <= 21 && y >= 4 && y <= 30);
    assert.equal(detectFramesFromGaps(data, 98, 32), 4);
    const a = analyzeSpriteSheet(data, 98, 32);
    assert.equal(a.frames, 4);
    assert.equal(a.source, "gaps");
    assert.ok(Math.abs(a.stride - 24.5) < 1e-9);
  });

  it("detects frames whose content changes a lot between steps", () => {
    const data = stripWithGaps(3, 96, 32, (k, x, y) => x >= 2 && x <= 29 && y >= 2 + k * 4 && y <= 20 + k * 3);
    assert.equal(analyzeSpriteSheet(data, 96, 32).frames, 3);
  });

  it("falls back to the width to height ratio when pixels cannot be read", () => {
    assert.equal(ratioFrames(256, 64), 4);
    assert.equal(ratioFrames(130, 64), 2);
    assert.equal(ratioFrames(100, 64), 1);
    const a = analyzeSpriteSheet(null, 192, 64);
    assert.equal(a.frames, 3);
    assert.equal(a.source, "ratio");
  });

  it("falls back to the ratio when touching frames do not match", () => {
    const width = 128;
    const height = 32;
    const data = new Uint8ClampedArray(width * height * 4);
    let seed = 12345;
    const next = () => {
      seed = (seed * 1103515245 + 12345) >>> 0;
      return (seed >>> 16) & 255;
    };
    for (let i = 0; i < width * height; i++) {
      data[i * 4] = next();
      data[i * 4 + 1] = next();
      data[i * 4 + 2] = next();
      data[i * 4 + 3] = 255;
    }
    assert.equal(analyzeSpriteSheet(data, width, height).frames, 4);
  });

  it("computes frame offsets without drifting into the neighbour", () => {
    assert.deepEqual([0, 1, 2, 3].map((k) => frameStart(k, 24.5)), [0, 25, 49, 74]);
  });
});

function canvasOf(width: number, height: number, fill: [number, number, number, number] | null) {
  const data = new Uint8ClampedArray(width * height * 4);
  if (fill) {
    for (let i = 0; i < width * height; i++) data.set(fill, i * 4);
  }
  const put = (x: number, y: number, px: [number, number, number, number]) => data.set(px, (y * width + x) * 4);
  return { data, put };
}

function drawMiner(put: (x: number, y: number, px: [number, number, number, number]) => void, x0: number, y0: number, w: number, h: number, frame: number) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      const fan = (x + y + frame) % 4 === 0;
      put(x0 + x, y0 + y, edge ? [20, 20, 30, 255] : fan ? [60, 220, 255, 255] : [90, 100, 130, 255]);
    }
  }
  put(x0 + Math.floor(w / 2), y0 + 2, [255, 255, 255, 255]);
}

describe("shop preview shows one frame of any sheet", () => {
  it("splits two tall frames packed into a square image", () => {
    const { data, put } = canvasOf(64, 64, null);
    drawMiner(put, 4, 2, 22, 60, 0);
    drawMiner(put, 36, 2, 22, 60, 1);
    const a = analyzeSpriteSheet(data, 64, 64);
    assert.equal(a.frames, 2);
    assert.equal(a.outW, 22);
    assert.equal(a.outH, 60);
  });

  it("keys out an opaque background and finds unevenly spaced frames", () => {
    const { data, put } = canvasOf(150, 50, [250, 250, 250, 255]);
    drawMiner(put, 6, 5, 28, 40, 0);
    drawMiner(put, 52, 6, 28, 40, 1);
    drawMiner(put, 101, 5, 28, 40, 2);
    const prepared = prepareSprite(data, 150, 50);
    assert.equal(prepared.keyed, true);
    assert.equal(prepared.analysis.frames, 3);
    assert.equal(prepared.analysis.source, "gaps");
    const widths = new Set(prepared.analysis.rects.map((r) => r.w));
    assert.equal(widths.size, 1);
    for (const r of prepared.analysis.rects) assert.ok(r.x >= 0 && r.x + r.w <= 150);
  });

  it("keeps white details inside the miner when the white background is removed", () => {
    const { data, put } = canvasOf(40, 40, [250, 250, 250, 255]);
    drawMiner(put, 8, 8, 24, 24, 0);
    const { mask, keyed } = buildContentMask(data, 40, 40);
    assert.equal(keyed, true);
    assert.equal(mask[0], 0);
    assert.equal(mask[(8 + 2) * 40 + 8 + 12], 1);
  });

  it("does not key a picture without a dominant border colour", () => {
    const { data } = canvasOf(32, 32, null);
    let seed = 7;
    for (let i = 0; i < 32 * 32; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      data.set([(seed >>> 8) & 255, (seed >>> 16) & 255, (seed >>> 24) & 255, 255], i * 4);
    }
    assert.equal(buildContentMask(data, 32, 32).keyed, false);
  });

  it("keeps a single square miner as one frame", () => {
    const { data, put } = canvasOf(48, 48, null);
    drawMiner(put, 6, 4, 36, 40, 0);
    assert.equal(analyzeSpriteSheet(data, 48, 48).frames, 1);
  });
});
