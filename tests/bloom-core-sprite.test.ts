import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { downsampleFrame, isExactStrip, parseFramesHint, parseStripColumns, pixelTargetSize, prepareSprite } from "@/lib/pixel/sprite-sheet";
import { parseSprite } from "@/lib/admin/catalog";

function decodePng(buf: Buffer): { width: number; height: number; data: Uint8ClampedArray } {
  let i = 8;
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  while (i < buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString("ascii", i + 4, i + 8);
    const body = buf.subarray(i + 8, i + 8 + len);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      assert.equal(body[8], 8);
      assert.equal(body[9], 6);
    }
    if (type === "IDAT") idat.push(body);
    i += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const data = new Uint8ClampedArray(width * height * 4);
  let p = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[p++];
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? data[y * stride + x - 4] : 0;
      const b = y > 0 ? data[(y - 1) * stride + x] : 0;
      const c = x >= 4 && y > 0 ? data[(y - 1) * stride + x - 4] : 0;
      let v = raw[p++];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      data[y * stride + x] = v & 255;
    }
  }
  return { width, height, data };
}

const SPRITE = "/miners/bloom-core.png#strip=33";
const png = decodePng(readFileSync(join(process.cwd(), "public", "miners", "bloom-core.png")));
const sql = readFileSync(join(process.cwd(), "supabase", "bloom-core-sprite.sql"), "utf8");

describe("Bloom Core 33-frame sprite", () => {
  it("is a valid catalog sprite with an exact 33-frame strip", () => {
    assert.equal(parseSprite(SPRITE).ok, true);
    assert.equal(isExactStrip(SPRITE), true);
    assert.equal(parseFramesHint(SPRITE), 33);
    assert.equal(parseStripColumns(SPRITE), 33);
    assert.equal(png.width, 62 * 33);
    assert.equal(png.height, 62);
  });

  it("splits into 33 same-size frames in order without jitter", () => {
    const prepared = prepareSprite(png.data, png.width, png.height, { hint: 33, exact: true, columns: 33 });
    const a = prepared.analysis;
    assert.equal(a.frames, 33);
    assert.equal(a.rects.length, 33);
    const sizes = new Set(a.rects.map((r) => `${r.w}x${r.h}`));
    assert.equal(sizes.size, 1);
    a.rects.forEach((r, k) => {
      assert.equal(r.x - a.crop.x, k * 62);
      assert.equal(r.y, a.crop.y);
    });
  });

  it("keeps the miner body when cleaning the background", () => {
    let before = 0;
    for (let i = 3; i < png.data.length; i += 4) if (png.data[i] >= 16) before += 1;
    const prepared = prepareSprite(png.data, png.width, png.height, { hint: 33, exact: true, columns: 33 });
    const px = prepared.pixels as Uint8ClampedArray;
    let after = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] >= 16) after += 1;
    assert.ok(after >= before * 0.97, `kept ${after} of ${before}`);
  });

  it("renders crisp frames at native size", () => {
    const prepared = prepareSprite(png.data, png.width, png.height, { hint: 33, exact: true, columns: 33 });
    const rect = prepared.analysis.rects[0];
    const size = pixelTargetSize(rect.w, rect.h);
    assert.deepEqual(size, { w: rect.w, h: rect.h });
    const out = downsampleFrame(prepared.pixels as Uint8ClampedArray, png.width, rect, size.w, size.h);
    for (let i = 3; i < out.length; i += 4) assert.ok(out[i] === 0 || out[i] === 255);
  });

  it("ships an update for every Bloom Core row", () => {
    assert.match(sql, /UPDATE public\.miners/);
    assert.match(sql, /\/miners\/bloom-core\.png#strip=33/);
    assert.doesNotMatch(sql, /^\s*--/m);
  });
});

describe("animation timing", () => {
  it("plays long animations at about 12 fps and short ones as before", async () => {
    const { frameDelay } = await import("@/lib/pixel/sprite-sheet");
    assert.equal(frameDelay(33), 83);
    assert.equal(frameDelay(4), 120);
    assert.equal(frameDelay(33, 10), 60);
  });
});

describe("small slot fit", () => {
  it("shrinks a 61px frame into a small slot without upscaling", async () => {
    const { fitInside } = await import("@/lib/pixel/sprite-sheet");
    assert.deepEqual(fitInside(61, 56, 36, 36), { w: 36, h: 33 });
    assert.deepEqual(fitInside(61, 56, 200, 200), { w: 61, h: 56 });
    assert.equal(fitInside(61, 56, 0, 10), null);
  });
});
