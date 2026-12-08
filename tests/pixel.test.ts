import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PixelCanvas, snapPixelScale, type IPixelFrame } from "@/lib/pixel/canvas";
import {
  ANIM_FRAMES,
  WORKSTATION_H,
  WORKSTATION_W,
  FLOOR_TILE_URI,
  PLANT_FRAME,
  POSTER_OVK_FRAME,
  getClockFrame,
  getFloorLampFrame,
  getWorkstationFrame,
  WALL_SHELF_FRAME,
  WALL_TILE_URI,
  getWallAcFrame,
} from "@/lib/pixel/office-sprites";
import { getGeneratorSpriteFrame, getMinerSpriteFrame } from "@/lib/pixel/device-sprites";

function runs(frame: IPixelFrame) {
  const out: { x: number; y: number; w: number; color: string }[] = [];
  for (const layer of frame.layers) {
    for (const p of layer.paths) {
      for (const m of Array.from(p.d.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g))) {
        out.push({ x: +m[1], y: +m[2], w: +m[3], color: p.color });
        assert.equal(m[3], m[4], "run must be closed with the same width");
      }
    }
  }
  return out;
}

describe("PixelCanvas", () => {
  it("merges equal neighbours in a row into one run, per color", () => {
    const c = new PixelCanvas(4, 2);
    c.hline(0, 0, 3, "#111111").px(3, 0, "#222222").px(1, 1, "#111111");
    const layer = c.toLayer();
    const dark = layer.paths.find((p) => p.color === "#111111");
    assert.equal(dark?.d, "M0 0h3v1h-3zM1 1h1v1h-1z");
    assert.equal(layer.paths.length, 2);
  });

  it("clips out-of-bounds drawing instead of throwing", () => {
    const c = new PixelCanvas(2, 2);
    c.rect(-3, -3, 10, 10, "#ffffff");
    assert.deepEqual(c.toLayer().paths, [{ color: "#ffffff", d: "M0 0h2v1h-2zM0 1h2v1h-2z" }]);
  });

  it("blit treats unknown characters as transparent and supports mirroring", () => {
    const c = new PixelCanvas(3, 1);
    c.blit(0, 0, ["a.b"], { a: "#aaaaaa", b: "#bbbbbb" }, true);
    assert.equal(c.get(0, 0), "#bbbbbb");
    assert.equal(c.get(1, 0), null);
    assert.equal(c.get(2, 0), "#aaaaaa");
  });
});

describe("snapPixelScale", () => {
  it("rounds down to whole physical pixels", () => {
    assert.equal(snapPixelScale(2.53, 1), 2);
    assert.equal(snapPixelScale(2.53, 2), 2.5);
    assert.equal(snapPixelScale(1.05, 3), 1);
  });

  it("never returns less than one physical pixel", () => {
    assert.equal(snapPixelScale(0.1, 1), 1);
    assert.equal(snapPixelScale(0.1, 2), 0.5);
    assert.equal(snapPixelScale(3, 0), 3);
  });
});

describe("office sprites", () => {
  const frames: [string, IPixelFrame][] = [
    ["plant", PLANT_FRAME],
    ["poster", POSTER_OVK_FRAME],
    ["lamp on", getFloorLampFrame(true)],
    ["lamp off", getFloorLampFrame(false)],
    ["clock", getClockFrame(2)],
    ...Array.from({ length: ANIM_FRAMES }, (_, f) => [`workstation ${f}`, getWorkstationFrame(f, false)] as [string, IPixelFrame]),
    ["workstation alert", getWorkstationFrame(1, true)],
    ["wall shelf", WALL_SHELF_FRAME],
    ["wall ac", getWallAcFrame(2)],
    ["wall ac idle", getWallAcFrame(null)],
    ...[1, 15, 45, 72, 100].map((id) => [`miner ${id}`, getMinerSpriteFrame({ minerId: id, tier: Math.ceil(id / 10), frame: 1, upgradeLevel: 3 })] as [string, IPixelFrame]),
    ...[1, 6, 10].map((t) => [`generator ${t}`, getGeneratorSpriteFrame(t, 3, true)] as [string, IPixelFrame]),
  ];

  for (const [name, frame] of frames) {
    it(`${name}: every pixel run stays inside the sprite`, () => {
      const all = runs(frame);
      assert.ok(all.length > 0);
      for (const r of all) {
        assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= frame.w && r.y < frame.h, `${name}: ${JSON.stringify(r)}`);
      }
    });
  }

  it("workstation uses one fixed art size for every frame", () => {
    for (let f = 0; f < ANIM_FRAMES; f++) {
      const fr = getWorkstationFrame(f, f % 2 === 0);
      assert.equal(fr.w, WORKSTATION_W);
      assert.equal(fr.h, WORKSTATION_H);
    }
  });

  it("frames are cached and animation actually changes pixels", () => {
    assert.equal(getWorkstationFrame(0, false), getWorkstationFrame(ANIM_FRAMES, false));
    assert.notDeepEqual(getWorkstationFrame(0, false), getWorkstationFrame(1, false));
    assert.notDeepEqual(getWorkstationFrame(0, false), getWorkstationFrame(0, true));
  });

  it("power deficit turns the screen chart red", () => {
    const colors = (fr: IPixelFrame) => new Set(fr.layers.flatMap((l) => l.paths.map((p) => p.color)));
    assert.ok(colors(getWorkstationFrame(0, true)).has("#ef4444"));
  });

  it("miner fans spin between frames and deficit tints the core red", () => {
    const base = { minerId: 5, tier: 1 };
    assert.notDeepEqual(getMinerSpriteFrame({ ...base, frame: 0 }), getMinerSpriteFrame({ ...base, frame: 1 }));
    const colors = (fr: IPixelFrame) => new Set(fr.layers.flatMap((l) => l.paths.map((p) => p.color)));
    assert.ok(colors(getMinerSpriteFrame({ ...base, frame: 0, deficit: true })).has("#ef4444"));
  });

  it("each of the 100 miners renders its own unique sprite", () => {
    const seen = new Set<string>();
    for (let id = 1; id <= 100; id++) {
      const frame = getMinerSpriteFrame({ minerId: id, tier: Math.ceil(id / 10), frame: 0 });
      seen.add(JSON.stringify(frame.layers));
    }
    assert.equal(seen.size, 100);
  });

  it("wall tile is a self-contained SVG data URI", () => {
    assert.match(WALL_TILE_URI, /^url\("data:image\/svg\+xml,/);
  });

  it("floor tile is a self-contained SVG data URI", () => {
    assert.match(FLOOR_TILE_URI, /^url\("data:image\/svg\+xml,/);
    assert.ok(decodeURIComponent(FLOOR_TILE_URI).includes("crispEdges"));
  });
});
