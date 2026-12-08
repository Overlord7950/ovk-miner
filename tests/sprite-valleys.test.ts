import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { analyzeSpriteSheet, detectFramesFromValleys, prepareSprite } from "@/lib/pixel/sprite-sheet";

function scene(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const g = 30 + Math.round((y / height) * 40);
      const floor = y > height * 0.85;
      data.set(floor ? [70, 60, 90, 255] : [g, g, g + 20, 255], (y * width + x) * 4);
    }
  }
  const box = (x0: number, y0: number, w: number, h: number, seed: number) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
        const detail = (x * 3 + y * 5 + seed) % 7 < 2;
        const px: [number, number, number, number] = edge ? [10, 10, 10, 255] : detail ? [255, 200 - seed * 30, 80 + seed * 40, 255] : [120 + seed * 30, 60, 160, 255];
        data.set(px, ((y0 + y) * width + x0 + x) * 4);
      }
    }
  };
  return { data, box };
}

describe("frames without transparent gaps", () => {
  it("finds three different miners on a shared background and floor", () => {
    const { data, box } = scene(150, 100);
    box(8, 20, 34, 70, 0);
    box(56, 14, 38, 76, 1);
    box(108, 22, 32, 68, 2);
    assert.equal(detectFramesFromValleys(data, 150, 100), 3);
    const a = prepareSprite(data, 150, 100).analysis;
    assert.equal(a.frames, 3);
    assert.ok(a.outW <= 50);
  });

  it("keeps one centred miner as a single frame", () => {
    const { data, box } = scene(150, 100);
    box(45, 10, 60, 80, 1);
    assert.equal(detectFramesFromValleys(data, 150, 100), null);
    assert.equal(analyzeSpriteSheet(data, 150, 100).frames, 1);
  });

  it("keeps one wide detailed miner as a single frame", () => {
    const { data, box } = scene(150, 100);
    box(5, 15, 140, 75, 2);
    assert.equal(detectFramesFromValleys(data, 150, 100), null);
  });
});
