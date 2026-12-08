import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildContentMask, downsampleFrame, integerFit, pixelTargetSize, prepareSprite } from "@/lib/pixel/sprite-sheet";

type TPx = [number, number, number, number];

function blank(w: number, h: number) {
  const data = new Uint8ClampedArray(w * h * 4);
  const put = (x: number, y: number, px: TPx) => data.set(px, (y * w + x) * 4);
  const fill = (x0: number, y0: number, fw: number, fh: number, px: TPx) => {
    for (let y = y0; y < y0 + fh; y++) for (let x = x0; x < x0 + fw; x++) put(x, y, px);
  };
  return { data, put, fill };
}

describe("custom miner background removal", () => {
  it("removes a dark plate floating on a transparent canvas", () => {
    const { data, fill } = blank(60, 60);
    fill(4, 4, 52, 52, [30, 32, 44, 255]);
    fill(20, 14, 20, 34, [200, 90, 220, 255]);
    const { mask, keyed } = buildContentMask(data, 60, 60);
    assert.equal(keyed, true);
    assert.equal(mask[6 * 60 + 6], 0);
    assert.equal(mask[30 * 60 + 30], 1);
  });

  it("keeps a thin pixel outline of a normal miner", () => {
    const { data, fill } = blank(40, 40);
    fill(8, 8, 24, 24, [20, 20, 30, 255]);
    fill(9, 9, 22, 22, [120, 160, 200, 255]);
    const { mask, keyed } = buildContentMask(data, 40, 40);
    assert.equal(keyed, false);
    assert.equal(mask[8 * 40 + 8], 1);
  });

  it("keys every cell of a packed animation on its own", () => {
    const { data, fill } = blank(80, 40);
    fill(0, 0, 40, 40, [245, 245, 245, 255]);
    fill(10, 6, 20, 30, [60, 200, 120, 255]);
    fill(44, 0, 32, 40, [245, 245, 245, 255]);
    fill(50, 6, 20, 30, [60, 200, 120, 255]);
    const prepared = prepareSprite(data, 80, 40, { hint: 2, exact: true, columns: 2 });
    assert.equal(prepared.keyed, true);
    assert.equal(prepared.analysis.frames, 2);
    const px = prepared.pixels as Uint8ClampedArray;
    assert.equal(px[(2 * 80 + 2) * 4 + 3], 0);
    assert.equal(px[(2 * 80 + 46) * 4 + 3], 0);
    assert.equal(px[(20 * 80 + 60) * 4 + 3], 255);
    assert.equal(prepared.analysis.outW, 20);
  });
});

describe("sharp pixel output", () => {
  it("shrinks big frames to the pixel grid and keeps small ones", () => {
    assert.deepEqual(pixelTargetSize(512, 384), { w: 64, h: 48 });
    assert.deepEqual(pixelTargetSize(32, 28), { w: 32, h: 28 });
  });

  it("produces only fully opaque or fully transparent pixels", () => {
    const { data, fill } = blank(8, 8);
    fill(0, 0, 4, 8, [200, 0, 0, 255]);
    fill(4, 0, 1, 8, [0, 0, 200, 90]);
    const out = downsampleFrame(data, 8, { x: 0, y: 0, w: 8, h: 8 }, 4, 4);
    for (let i = 3; i < out.length; i += 4) assert.ok(out[i] === 0 || out[i] === 255);
    assert.deepEqual(Array.from(out.slice(0, 4)), [200, 0, 0, 255]);
    assert.equal(out[(0 * 4 + 3) * 4 + 3], 0);
  });
});

describe("integer pixel scale", () => {
  it("scales a frame by whole steps to fit the box", () => {
    assert.deepEqual(integerFit(32, 28, 96, 96), { w: 96, h: 84 });
    assert.deepEqual(integerFit(64, 48, 96, 96), { w: 64, h: 48 });
    assert.equal(integerFit(64, 64, 40, 40), null);
  });
});
